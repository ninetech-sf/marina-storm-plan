-- An unfinished checklist belongs only to boats that stay.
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
  insert into public.boat_moves (marina_id, storm_id, boat_id, from_slip_id, to_slip_id, status, decided_by, decided_at, done_at)
  select v_marina, v_storm, b.id, b.slip_id, z.id, 'done', auth.uid(), v_start + interval '20 hours', v_start + (24 + b.n) * interval '1 hour'
  from (select b.id, b.slip_id, row_number() over (order by b.name) as n from public.boats b join public.slips s on s.id = b.slip_id
      where b.marina_id = v_marina and s.exposure = 3 and b.length_ft <= 45 and b.beam_ft <= 15 and b.draft_ft <= 8
        and exists (select 1 from public.boat_plans p where p.storm_id = v_storm and p.boat_id = b.id and p.response = 'stay')) b
    join (select id, row_number() over (order by code) as n from public.slips s
      where marina_id = v_marina and exposure = 1 and not exists (select 1 from public.boats where slip_id = s.id)) z using (n)
  where n <= 6;
  return v_marina;
end $$;
