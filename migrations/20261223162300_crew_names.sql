-- Who moved each boat. The crew has no accounts, so it is the name typed on the phone, not a proven identity.
alter table public.boat_moves add column done_by text;

drop function private.finish_move(public.boat_moves, timestamptz);
create function private.finish_move(p_move public.boat_moves, p_at timestamptz, p_by text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_move.status <> 'approved' then raise exception 'NOT_APPROVED'; end if;
  perform private.check_move(p_move.storm_id, p_move.boat_id, p_move.to_slip_id);
  update public.boats set slip_id = p_move.to_slip_id where id = p_move.boat_id;
  update public.boat_moves set status = 'done', done_at = p_at, done_by = trim(p_by) where id = p_move.id;
end $$;

create or replace function public.complete_move(p_move uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.finish_move(private.lock_move(p_move), now(),
    (select coalesce(nullif(name, ''), email) from auth."user" where id = auth.uid()));
end $$;

-- The name is optional: a phone may still hold moves saved before it was asked for.
drop function public.complete_crew_move(text, uuid, timestamptz);
create function public.complete_crew_move(p_token text, p_move uuid, p_done_at timestamptz, p_by text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_move public.boat_moves;
begin
  select v.* into v_move from public.boat_moves v join public.marinas m on m.id = v.marina_id
    where v.id = p_move and m.crew_token = p_token;
  if v_move.id is null then raise exception 'NOT_FOUND'; end if;
  if p_by is not null and not private.is_clean_text(p_by, 60) then raise exception 'INVALID_NAME'; end if;
  perform private.lock_active_storm(v_move.storm_id);
  -- Read again: it may have changed while waiting for the storm.
  select * into v_move from public.boat_moves where id = p_move;
  if v_move.id is null then raise exception 'NOT_FOUND'; end if;
  if v_move.status <> 'done' then
    perform private.finish_move(v_move, least(now(), greatest(coalesce(p_done_at, now()), v_move.decided_at)), p_by);
  end if;
  return public.get_crew_plan(p_token);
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
          'decided_by', coalesce(nullif(u.name, ''), u.email), 'decided_at', m.decided_at, 'done_at', m.done_at, 'done_by', m.done_by)
          order by m.decided_at nulls last, b.name), '[]')
        from public.boat_moves m join public.boats b on b.id = m.boat_id
          join public.slips a on a.id = m.from_slip_id join public.slips z on z.id = m.to_slip_id
          left join auth."user" u on u.id = m.decided_by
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

create or replace function public.start_demo() returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_marina uuid := private.create_demo_marina();
  v_storm uuid;
  v_start timestamptz := now() - interval '92 days';
begin
  perform 1 from public.marinas where id = v_marina for update;
  if exists (select 1 from public.storms where marina_id = v_marina) then return v_marina; end if;
  insert into public.storms (marina_id, name, arrives_at, status, created_at, closed_at)
    values (v_marina, 'Tropical Storm Perla', v_start + interval '60 hours', 'closed', v_start, v_start + interval '84 hours')
    returning id into v_storm;
  insert into public.boat_plans (marina_id, storm_id, boat_id, response, done, signed_name, signed_at, departed_at, responded_at)
  select v_marina, v_storm, b.id, d.response,
    case when b.n % 16 = 5 and d.response = 'stay' then array['fenders'] else coalesce(private.owner_tasks(d.response), '{}') end,
    case when d.response is not null then b.owner_name end, d.answered, case when d.response = 'leave' then v_start + interval '30 hours' end, d.answered
  from (select *, row_number() over (order by name) as n from public.boats where marina_id = v_marina) b,
    lateral (select case when b.n % 20 = 3 then null when b.n % 14 = 9 then 'leave' else 'stay' end as response) r,
    lateral (select r.response, case when r.response is not null then v_start + b.n * interval '19 minutes' end as answered) d;
  -- Exposed boats that fit a protected slip, paired with the free ones.
  insert into public.boat_moves (marina_id, storm_id, boat_id, from_slip_id, to_slip_id, status, decided_by, decided_at, done_at, done_by)
  select v_marina, v_storm, b.id, b.slip_id, z.id, 'done', auth.uid(), v_start + interval '20 hours', v_start + (24 + b.n) * interval '1 hour',
    case when b.n % 2 = 0 then 'Luis Ortega' else 'Dana Cole' end
  from (select b.id, b.slip_id, row_number() over (order by b.name) as n from public.boats b join public.slips s on s.id = b.slip_id
      where b.marina_id = v_marina and s.exposure = 3 and b.length_ft <= 45 and b.beam_ft <= 15 and b.draft_ft <= 8
        and exists (select 1 from public.boat_plans p where p.storm_id = v_storm and p.boat_id = b.id and p.response = 'stay')) b
    join (select id, row_number() over (order by code) as n from public.slips s
      where marina_id = v_marina and exposure = 1 and not exists (select 1 from public.boats where slip_id = s.id)) z using (n)
  where n <= 6;
  return v_marina;
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_marinas() to authenticated;
revoke execute on function public.complete_crew_move from public;
grant execute on function public.complete_crew_move to anon, authenticated;
