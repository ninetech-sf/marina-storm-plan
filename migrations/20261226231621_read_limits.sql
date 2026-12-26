-- One read touches at most two tables. Tables linked back and forth (marina, boats, marina...) multiply their rows,
-- and a few such reads at once stop the database for everyone. Every table's policy calls this once per read.
create or replace function private.my_marinas() returns setof uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_tables integer := coalesce(nullif(current_setting('holdfast.tables', true), ''), '0')::integer + 1;
begin
  if v_tables > 2 then raise exception 'TOO_MANY_TABLES'; end if;
  perform set_config('holdfast.tables', v_tables::text, true);
  return query select marina_id from public.marina_members where user_id = (select auth.uid());
end $$;

-- People type their account name when they sign up, with no limit.
create function private.account_name(p_user text) returns text language sql stable security definer set search_path = ''
  as $$ select left(coalesce(nullif(trim(name), ''), email), 120) from auth."user" where id = p_user $$;

create or replace function public.complete_move(p_move uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.finish_move(private.lock_move(p_move), now(),
    private.account_name(auth.uid()));
end $$;

create or replace function public.storm_history(p_marina uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_member(p_marina) then raise exception 'NOT_FOUND'; end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'name', s.name, 'arrives_at', s.arrives_at, 'activated_at', s.created_at, 'closed_at', s.closed_at,
      'boats', p.boats, 'answered', p.answered, 'ready', p.ready, 'departed', p.departed, 'answer_minutes', p.answer_minutes,
      'photos', (select count(*) from public.boat_photos f join public.boat_plans x on x.id = f.plan_id where x.storm_id = s.id),
      'moves', (
        select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'boat', b.name, 'from', a.code, 'to', z.code, 'status', m.status,
          'decided_by', private.account_name(m.decided_by), 'decided_at', m.decided_at, 'done_at', m.done_at, 'done_by', m.done_by)
          order by m.decided_at nulls last, b.name), '[]')
        from public.boat_moves m join public.boats b on b.id = m.boat_id
          join public.slips a on a.id = m.from_slip_id join public.slips z on z.id = m.to_slip_id
        where m.storm_id = s.id)
    ) order by s.created_at desc), '[]')
    from public.storms s cross join lateral (
      select count(*) as boats, count(response) as answered, count(departed_at) as departed,
        count(*) filter (where status = 'ready' and departed_at is null) as ready,
        round(percentile_cont(0.5) within group (order by extract(epoch from responded_at - s.created_at) / 60)) as answer_minutes
      from public.boat_plans where storm_id = s.id
    ) p
    where s.marina_id = p_marina);
end $$;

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
    v_staff := private.account_name(auth.uid());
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

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_marinas() to authenticated;
