-- Limits found while attacking our own app: what a link or an account can store stays small.

-- One printable line. Direction overrides and zero-width characters can disguise what a name says.
create function private.is_clean_text(p_text text, p_max integer) returns boolean language sql immutable set search_path = ''
  as $$ select coalesce(length(trim(p_text)) between 1 and p_max
    and p_text !~ '[\u0001-\u001F\u007F-\u009F\u200B-\u200F\u2028-\u202E\u2060-\u2069\uFEFF]', false) $$;

create or replace function public.activate_storm(p_marina uuid, p_name text, p_arrives_at timestamptz) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_storm uuid;
begin
  if not private.is_member(p_marina) then raise exception 'NOT_FOUND'; end if;
  if not private.is_clean_text(p_name, 80) then raise exception 'INVALID_NAME'; end if;
  if p_arrives_at is null or p_arrives_at not between now() - interval '1 day' and now() + interval '10 days' then
    raise exception 'INVALID_DATE';
  end if;
  begin
    insert into public.storms (marina_id, name, arrives_at) values (p_marina, trim(p_name), p_arrives_at)
      returning id into v_storm;
  exception when unique_violation then raise exception 'STORM_ALREADY_ACTIVE';
  end;
  insert into public.boat_plans (marina_id, storm_id, boat_id)
    select marina_id, v_storm, id from public.boats where marina_id = p_marina and slip_id is not null;
  -- The last ten storms are the history a marina keeps.
  delete from public.storms where id in (
    select id from public.storms where marina_id = p_marina and status = 'closed' order by created_at desc offset 9);
  return v_storm;
end $$;

create or replace function public.propose_moves(p_storm uuid, p_moves jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_storm public.storms;
  v_move record;
begin
  if not exists (select 1 from public.storms where id = p_storm and private.is_member(marina_id)) then
    raise exception 'NOT_FOUND';
  end if;
  if jsonb_array_length(p_moves) > 500 then raise exception 'TOO_MANY'; end if;
  v_storm := private.lock_active_storm(p_storm);
  delete from public.boat_moves where storm_id = p_storm and status in ('proposed', 'rejected');
  for v_move in select * from jsonb_to_recordset(p_moves) as m(boat_id uuid, to_slip_id uuid) loop
    perform private.check_move(p_storm, v_move.boat_id, v_move.to_slip_id);
    if exists (select 1 from public.boat_moves where storm_id = p_storm and boat_id = v_move.boat_id and status in ('proposed', 'approved')) then
      raise exception 'BOAT_ALREADY_MOVING';
    end if;
    begin
      insert into public.boat_moves (marina_id, storm_id, boat_id, from_slip_id, to_slip_id)
        select v_storm.marina_id, p_storm, id, slip_id, v_move.to_slip_id from public.boats where id = v_move.boat_id;
    exception when unique_violation then raise exception 'SLIP_TAKEN';
    end;
  end loop;
end $$;

create or replace function public.submit_owner_plan(p_token text, p_response text, p_done text[], p_signed_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_plan public.boat_plans;
  v_tasks text[] := private.owner_tasks(p_response);
  v_name text := nullif(trim(p_signed_name), '');
  v_same boolean;
begin
  if v_name is not null and not private.is_clean_text(v_name, 120) then raise exception 'INVALID_NAME'; end if;
  select * into v_plan from public.boat_plans where token = p_token;
  if v_plan.id is null then raise exception 'NOT_FOUND'; end if;
  perform private.lock_active_storm(v_plan.storm_id);
  select * into v_plan from public.boat_plans where id = v_plan.id;
  if v_plan.departed_at is not null then raise exception 'ALREADY_DEPARTED'; end if;
  if v_tasks is null then raise exception 'INVALID_RESPONSE'; end if;
  -- Each task at most once, so the stored list is never longer than the checklist.
  if p_done is null or not p_done <@ v_tasks
    or cardinality(p_done) > (select count(distinct t) from unnest(p_done) as t) then
    raise exception 'INVALID_TASK';
  end if;

  -- A signature covers one decision: changing it asks for a new one.
  v_same := v_plan.response is not distinct from p_response;
  update public.boat_plans set
    response = p_response,
    done = p_done,
    signed_name = coalesce(v_name, case when v_same then v_plan.signed_name end),
    signed_at = case when v_name is not null then now() when v_same then v_plan.signed_at end,
    updated_at = now()
  where id = v_plan.id;

  if p_response = 'leave' then
    update public.boat_moves set status = 'cancelled'
      where storm_id = v_plan.storm_id and boat_id = v_plan.boat_id and status in ('proposed', 'approved');
  end if;
  return public.get_owner_plan(p_token);
end $$;

-- There is no scheduler on the free plan, so each new demo clears a few old ones.
create function private.clear_old_demos() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.marinas where id in (
    select id from public.marinas where demo_owner is not null and created_at < now() - interval '14 days'
    order by created_at limit 20 for update skip locked);
  return null;
end $$;
create trigger marinas_clear_old_demos after insert on public.marinas
  for each row when (new.demo_owner is not null) execute function private.clear_old_demos();
create index marinas_old_demos_idx on public.marinas (created_at) where demo_owner is not null;

revoke execute on all functions in schema private from public;
grant execute on function private.my_marinas() to authenticated;
