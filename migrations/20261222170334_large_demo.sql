-- A demo the size of a large marina: 8 docks, 128 slips and 84 boats.

-- Docks are lettered in the order given and drawn from land to open water. Slips run along both sides.
create function private.draw_slips(p_marina uuid, p_docks jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(p_docks) is distinct from 'array' or jsonb_array_length(p_docks) not between 1 and 8 then
    raise exception 'INVALID_DOCKS';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_docks) as o(dock),
      jsonb_to_record(o.dock) as r(slips integer, length_ft numeric, beam_ft numeric, depth_ft numeric)
    where (r.slips between 1 and 24 and r.length_ft <= 400 and r.beam_ft <= 100 and r.depth_ft <= 100) is not true) then
    raise exception 'INVALID_DOCKS';
  end if;
  insert into public.slips (marina_id, code, length_ft, beam_ft, depth_ft, exposure, map_x, map_y, map_width, map_height)
  select p_marina, chr(64 + d.n::integer) || i, d.length_ft, d.beam_ft, d.depth_ft, d.exposure,
    -- Many docks are drawn closer together, so the whole marina still fits on a screen.
    100 + (d.place - 1) * (case when jsonb_array_length(p_docks) > 3 then 230 else 310 end) + case when i > ceil(d.slips / 2.0) then 96 else 0 end,
    120 + ((i - 1) % ceil(d.slips / 2.0)::integer) * 90, 80, 70
  from (
    select o.n, r.*, row_number() over (order by r.exposure, o.n) as place
    from jsonb_array_elements(p_docks) with ordinality as o(dock, n),
      jsonb_to_record(o.dock) as r(slips integer, length_ft numeric, beam_ft numeric, depth_ft numeric, exposure smallint)
  ) as d, generate_series(1, d.slips) as i;
exception when data_exception or check_violation or not_null_violation then raise exception 'INVALID_DOCKS';
end $$;

create or replace function public.create_marina(p_name text, p_timezone text, p_docks jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user text := auth.uid();
  v_marina uuid;
begin
  if not exists (select 1 from auth."user" where id = v_user and "emailVerified") then
    raise exception 'EMAIL_NOT_CONFIRMED';
  end if;
  if not private.is_clean_text(p_name, 80) then raise exception 'INVALID_NAME'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then
    raise exception 'INVALID_TIMEZONE';
  end if;
  begin
    insert into public.marinas (name, timezone, owner_id) values (trim(p_name), p_timezone, v_user) returning id into v_marina;
  exception when unique_violation then raise exception 'MARINA_EXISTS';
  end;
  insert into public.marina_members (marina_id, user_id) values (v_marina, v_user);

  perform private.draw_slips(v_marina, p_docks);
  return v_marina;
end $$;


create or replace function private.create_demo_marina() returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user text := auth.uid();
  v_marina uuid;
begin
  if v_user is null then raise exception 'NOT_FOUND'; end if;
  insert into public.marinas (name, timezone, demo_owner) values ('Coral Point Marina', 'America/Puerto_Rico', v_user)
    on conflict (demo_owner) do nothing returning id into v_marina;
  if v_marina is null then
    select id into v_marina from public.marinas where demo_owner = v_user;
    return v_marina;
  end if;
  insert into public.marina_members (marina_id, user_id) values (v_marina, v_user);
  perform private.draw_slips(v_marina, '[
    {"slips": 16, "length_ft": 45, "beam_ft": 15, "depth_ft": 8, "exposure": 1},
    {"slips": 16, "length_ft": 45, "beam_ft": 15, "depth_ft": 9, "exposure": 1},
    {"slips": 16, "length_ft": 50, "beam_ft": 16, "depth_ft": 9, "exposure": 2},
    {"slips": 16, "length_ft": 50, "beam_ft": 16, "depth_ft": 9, "exposure": 2},
    {"slips": 16, "length_ft": 50, "beam_ft": 16, "depth_ft": 10, "exposure": 2},
    {"slips": 16, "length_ft": 60, "beam_ft": 20, "depth_ft": 11, "exposure": 3},
    {"slips": 16, "length_ft": 65, "beam_ft": 24, "depth_ft": 12, "exposure": 3},
    {"slips": 16, "length_ft": 80, "beam_ft": 24, "depth_ft": 14, "exposure": 3}]');

  -- The same fictional fleet every time. Sizes follow each slip, so every boat fits where it is.
  insert into public.boats (marina_id, name, length_ft, beam_ft, draft_ft, owner_name, owner_phone, owner_email, owner_lang, slip_id)
  select v_marina, (string_to_array('Second Wind,La Perla,Blue Heron,Sol y Sal,Wanderlust,Marea Alta,Night Heron,Caribe Azul,Sea Biscuit,Dos Mares,Resolute,Brisa,Pelican Post,Estrella,Tradewind,Luna Llena,Osprey,Tortuga,Fair Wind,Mar Adentro,Kingfisher,La Sirena,Slack Tide,Coquí,Sandpiper,Alma Marina,Windward,Rumbo Sur,Morning Star,El Faro,Driftwood,Buena Vista,Compass Rose,Caracola,Salty Dog,Viento Norte,Moonraker,Arrecife,Halcyon,Isla Verde,Barnacle,Coral Rojo,Northern Light,Delfín,Gull Wing,La Bonita,High Tide,Pescador,Sea Glass,Ola Mansa,Mockingbird,Corsario,Quiet Storm,Almendro,Tidewater,Flamenco,Blue Peter,Bahía Honda,Starboard Home,Madrugada,Fiddler,Palmera,Long Reach,Gaviota,Silver Lining,Trinidad,Harbor Mist,Manatí,Evening Tide,Cielo Claro,Sea Otter,Canela,Lucky Penny,Carey,Anchor Inn,Navegante,Bluefin,Mariposa,Open Horizon,Guayacán,Odyssey,Celeste,Black Pearl Bay,Tamarindo', ','))[n],
    length_ft, least(round(length_ft * (0.29 + (n * 5 % 6) * 0.01), 1), s.beam_ft - 0.5), least(2.5 + (n * 7 % 11) * 0.5, s.depth_ft),
    (string_to_array('Grace,Tom,Priya,Owen,Hannah,James,Dana,Ruth,Ben,Nora,Paul,Alice,Mark,June,Rosa,Luis,Elena,Marco,Camila,Andrés,Isabel,Diego,Lucía,Mateo,Sofía,Javier,Valeria,Hugo', ','))[1 + n % 28]
      || ' ' || (string_to_array('Miller,Medina,Becker,Ortega,Shah,Vargas,Clark,Rivas,Lee,Torres,Porter,Molina,Coleman,Cruz,Foster,Reyes,Walsh,Navarro,Hughes,Santos,Grant,Pagán,Wells,Fuentes', ','))[1 + n * 5 % 24],
    '+1 555-01' || lpad(n::text, 2, '0'), 'owner' || n || '@example.com', case when n % 28 < 14 then 'en' else 'es' end, s.id
  from (
    select *, row_number() over (order by left(code, 1), substr(code, 2)::integer) as n
    from public.slips
    where marina_id = v_marina and not code = any (string_to_array('A3,A6,A9,A12,A15,B2,B5,B8,B11,B14,B16,C4,C8,C12,C15,D4,D8,D12,D15,E4,E8,E12,E15,'
      || 'F2,F5,F7,F10,F13,F16,G1,G4,G6,G9,G11,G14,G16,H2,H3,H6,H8,H10,H12,H14,H16', ','))
  ) s, lateral (select floor(s.length_ft * (0.62 + (s.n * 7 % 36) * 0.01)) as length_ft) l;
  return v_marina;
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
    case when b.n % 16 = 5 then array['fenders'] else coalesce(private.owner_tasks(d.response), '{}') end,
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

-- Demo only. Answers go through the function every owner page uses.
create function public.simulate_owner_replies(p_storm uuid) returns void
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
  end loop;
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_marinas() to authenticated;
revoke execute on function public.simulate_owner_replies from public, anon;
grant execute on function public.simulate_owner_replies to authenticated;
