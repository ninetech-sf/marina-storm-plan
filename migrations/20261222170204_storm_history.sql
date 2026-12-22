-- What management asks after a storm: who answered, how fast, which boats moved and who approved it.
alter table public.storms add column closed_at timestamptz;
alter table public.boat_plans add column responded_at timestamptz;

create function private.stamp_storm() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'closed' and old.status = 'active' then new.closed_at := now(); end if;
  return new;
end $$;
create trigger storms_stamp before update on public.storms for each row execute function private.stamp_storm();

create function private.stamp_plan() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.response is not null and new.responded_at is null then new.responded_at := now(); end if;
  return new;
end $$;
create trigger boat_plans_stamp before update on public.boat_plans for each row execute function private.stamp_plan();

create function public.storm_history(p_marina uuid) returns jsonb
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
          'decided_by', coalesce(nullif(u.name, ''), u.email), 'decided_at', m.decided_at, 'done_at', m.done_at)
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

-- A demo starts with one finished storm, so its history has something to show.
alter function public.start_demo() set schema private;
alter function private.start_demo() rename to create_demo_marina;

create function public.start_demo() returns uuid language plpgsql security definer set search_path = '' as $$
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
    case when b.name = 'Night Heron' then array['fenders'] else coalesce(private.owner_tasks(d.response), '{}') end,
    case when d.response is not null and b.name <> 'Night Heron' then b.owner_name end,
    case when d.response is not null and b.name <> 'Night Heron' then v_start + d.minutes * interval '1 minute' end,
    case when d.response = 'leave' then v_start + interval '30 hours' end,
    case when d.response is not null then v_start + d.minutes * interval '1 minute' end
  from (select *, row_number() over (order by name) as n from public.boats where marina_id = v_marina) b,
    lateral (select case b.name when 'Pelican Post' then null when 'Odyssey' then 'leave' else 'stay' end as response, b.n * 37 as minutes) d;
  insert into public.boat_moves (marina_id, storm_id, boat_id, from_slip_id, to_slip_id, status, decided_by, decided_at, done_at)
  select v_marina, v_storm, b.id, b.slip_id, z.id, 'done', auth.uid(), v_start + interval '20 hours', v_start + v.hours * interval '1 hour'
  from (values ('Resolute', 'A2', 26), ('Brisa', 'A4', 27), ('Tradewind', 'A5', 29)) as v(boat, slip, hours)
    join public.boats b on b.marina_id = v_marina and b.name = v.boat
    join public.slips z on z.marina_id = v_marina and z.code = v.slip;
  return v_marina;
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_marinas() to authenticated;
revoke execute on function public.storm_history, public.start_demo from public, anon;
grant execute on function public.storm_history, public.start_demo to authenticated;
