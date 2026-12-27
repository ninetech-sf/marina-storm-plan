-- A demo needs no account: the visitor's browser makes up a key and sends it, and the database keeps only its hash.
-- So nobody can open accounts without a mailbox, which is how a stranger could fill the free database.
alter table public.marinas drop constraint marinas_demo_owner_fkey; -- now an account id or a key's hash
alter table public.marinas add column demo_network text; -- where it was opened from, for an hour

create function private.demo_visitor() returns text language sql stable set search_path = '' as $$
  select encode(sha256(convert_to(k, 'UTF8')), 'hex')
  from (select nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-demo-key' as k) h
  where auth.uid() is null and k ~ '^[0-9a-f]{64}$'
$$;

/* CloudFront writes this header itself, so a visitor cannot make one up. An IPv6 user owns a whole /64. */
create function private.visitor_network() returns text language plpgsql stable set search_path = '' as $$
declare
  v_address inet := regexp_replace(nullif(current_setting('request.headers', true), '')::jsonb ->> 'cloudfront-viewer-address', ':[0-9]+$', '');
begin
  return network(set_masklen(v_address, case family(v_address) when 4 then 32 else 64 end));
end $$;

create or replace function private.is_member(p_marina uuid) returns boolean language sql stable security definer set search_path = ''
  as $$ select exists (select 1 from public.marina_members where marina_id = p_marina and user_id = auth.uid())
    or exists (select 1 from public.marinas where id = p_marina and demo_owner = private.demo_visitor()) $$;

create or replace function private.my_marinas() returns setof uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_tables integer := coalesce(nullif(current_setting('holdfast.tables', true), ''), '0')::integer + 1;
begin
  if v_tables > 2 then raise exception 'TOO_MANY_TABLES'; end if;
  perform set_config('holdfast.tables', v_tables::text, true);
  return query select marina_id from public.marina_members where user_id = (select auth.uid())
    union all select id from public.marinas where demo_owner = (select private.demo_visitor());
end $$;

create or replace function private.account_name(p_user text) returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select left(coalesce(nullif(trim(name), ''), email), 120) from auth."user" where id = p_user),
    case when private.demo_visitor() is not null then 'Demo' end)
$$;

create or replace function private.make_room_for_demo() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_max integer := (select demos from private.demo_limits());
  v_full boolean := (select count(*) from public.marinas where demo_owner is not null) >= v_max;
begin
  if exists (select 1 from public.marinas where demo_owner = new.demo_owner) then return new; end if;
  delete from public.marinas where id in (
    select id from public.marinas
    where demo_owner is not null and created_at < now() - case when v_full then interval '1 hour' else interval '14 days' end
    order by created_at limit 20 for update skip locked);
  if (select count(*) from public.marinas where demo_owner is not null) >= v_max then raise exception 'DEMO_FULL'; end if;
  -- One network cannot take every place.
  update public.marinas set demo_network = null where demo_network is not null and created_at < now() - interval '1 hour';
  new.demo_network := private.visitor_network();
  if (select count(*) from public.marinas where demo_network = new.demo_network) >= 20 then raise exception 'DEMO_FULL'; end if;
  return new;
end $$;

do $$ -- the same demo, for an account or a key
declare v_old text := pg_get_functiondef('private.create_demo_marina()'::regprocedure);
  v_new text := replace(replace(v_old, 'v_user text := auth.uid();', 'v_user text := coalesce(auth.uid(), private.demo_visitor());'),
    'insert into public.marina_members (marina_id, user_id) values (v_marina, v_user);',
    'if auth.uid() is not null then insert into public.marina_members (marina_id, user_id) values (v_marina, v_user); end if;');
begin
  execute v_new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['marinas', 'slips', 'boats', 'storms', 'boat_plans', 'boat_moves'] loop
    execute format('alter policy members_read on public.%I to authenticated, anon', t);
    execute format('grant select on public.%I to anon', t);
  end loop;
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_marinas() to anon, authenticated;
-- Only what the demo uses. Creating and deleting real marinas stays for accounts.
grant execute on function public.start_demo, public.activate_storm, public.close_storm, public.propose_moves, public.decide_move,
  public.complete_move, public.mark_departed, public.add_boat, public.import_boats, public.berth_boat, public.remove_boat,
  public.get_boat_photos, public.add_boat_photo, public.remove_boat_photo,
  public.get_marina_plan, public.storm_history, public.simulate_owner_replies, public.set_crew_link, public.renew_owner_link to anon;
