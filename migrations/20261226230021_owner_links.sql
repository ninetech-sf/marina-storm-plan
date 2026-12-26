-- Owner links end 30 days after the storm closes and can be replaced, and an answer says when the marina gave it.
alter table public.boat_plans add column recorded_by text; -- the staff member, or null when the owner answered from the link

create function private.links_expired(p_storm public.storms) returns boolean language sql stable set search_path = ''
  as $$ select p_storm.status = 'closed' and coalesce(p_storm.closed_at, p_storm.created_at) < now() - interval '30 days' $$;

create or replace function public.get_owner_plan(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_result jsonb;
  v_storm public.storms;
begin
  select s.* into v_storm from public.boat_plans p join public.storms s on s.id = p.storm_id where p.token = p_token;
  if v_storm.id is null then raise exception 'NOT_FOUND'; end if;
  if private.links_expired(v_storm) then raise exception 'LINK_EXPIRED'; end if;
  select jsonb_build_object(
    'marina_name', m.name, 'timezone', m.timezone,
    'storm_name', s.name, 'arrives_at', s.arrives_at, 'storm_status', s.status,
    'boat_name', b.name, 'slip_code', sl.code, 'lang', b.owner_lang,
    'response', p.response, 'status', p.status, 'done', p.done,
    'tasks', private.owner_tasks(p.response),
    'task_options', jsonb_build_object('stay', private.owner_tasks('stay'), 'leave', private.owner_tasks('leave')),
    'signed_name', p.signed_name, 'signed_at', p.signed_at, 'recorded_by_marina', p.recorded_by is not null, 'departed_at', p.departed_at
  ) into v_result
  from public.boat_plans p
    join public.storms s on s.id = p.storm_id
    join public.marinas m on m.id = p.marina_id
    join public.boats b on b.id = p.boat_id
    left join public.slips sl on sl.id = b.slip_id
  where p.token = p_token;
  return v_result;
end $$;

create or replace function public.get_owner_photos(p_token text) returns table (id uuid, stage text, created_at timestamptz, image text)
language sql stable security definer set search_path = '' as $$
  select f.* from public.boat_plans p join public.storms s on s.id = p.storm_id, private.photos_of(p.id) f
  where p.token = p_token and not private.links_expired(s)
$$;

create or replace function public.submit_owner_plan(p_token text, p_response text, p_done text[], p_signed_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_plan public.boat_plans;
  v_tasks text[] := private.owner_tasks(p_response);
  v_name text := nullif(trim(p_signed_name), '');
  v_same boolean;
  v_staff text;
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
  if private.is_member(v_plan.marina_id) then
    select left(coalesce(nullif(trim(name), ''), email), 120) into v_staff from auth."user" where id = auth.uid();
  end if;
  update public.boat_plans set
    response = p_response,
    done = p_done,
    signed_name = coalesce(v_name, case when v_same then v_plan.signed_name end),
    signed_at = case when v_name is not null then now() when v_same then v_plan.signed_at end,
    -- Staff who touch an answer stay on record until the owner signs or decides again.
    recorded_by = coalesce(v_staff, case when v_same and v_name is null then v_plan.recorded_by end),
    updated_at = now()
  where id = v_plan.id;

  if p_response = 'leave' then
    update public.boat_moves set status = 'cancelled'
      where storm_id = v_plan.storm_id and boat_id = v_plan.boat_id and status in ('proposed', 'approved');
  end if;
  return public.get_owner_plan(p_token);
end $$;

create or replace function public.simulate_owner_replies(p_storm uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_plan record;
  v_response text;
  v_tasks text[];
begin
  if not exists (select 1 from public.storms s join public.marinas m on m.id = s.marina_id
      where s.id = p_storm and m.demo_owner is not null and private.is_member(m.id)) then
    raise exception 'NOT_FOUND';
  end if;
  for v_plan in
    select p.token, b.owner_name, row_number() over (order by b.owner_email) % 9 as n
    from public.boat_plans p join public.boats b on b.id = p.boat_id where p.storm_id = p_storm and p.response is null
  loop
    continue when v_plan.n in (2, 7);
    v_response := case when v_plan.n = 5 then 'leave' else 'stay' end;
    v_tasks := private.owner_tasks(v_response);
    perform public.submit_owner_plan(v_plan.token, v_response,
      case when v_plan.n in (1, 4) then v_tasks[1:3] else v_tasks end, case when v_plan.n <> 4 then v_plan.owner_name end);
    update public.boat_plans set recorded_by = null where token = v_plan.token;
  end loop;
end $$;

-- For a link that reached the wrong person: the old one stops at once and the answer stays.
create function public.renew_owner_link(p_plan uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_token text;
begin
  update public.boat_plans set token = default where id = p_plan and private.is_member(marina_id) returning token into v_token;
  if v_token is null then raise exception 'NOT_FOUND'; end if;
  return v_token;
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_marinas() to authenticated;
revoke execute on function public.renew_owner_link from public, anon;
grant execute on function public.renew_owner_link to authenticated;
