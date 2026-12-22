-- A private sandbox per visitor, so people trying the demo never see or undo each other's work.
create function public.start_demo() returns uuid language plpgsql security definer set search_path = '' as $$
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

  -- Three docks of eight slips, four per side: A is inside the basin, C faces open water.
  insert into public.slips (marina_id, code, length_ft, beam_ft, depth_ft, exposure, map_x, map_y, map_width, map_height)
  select v_marina, d.dock || n, d.length_ft, d.beam_ft, d.depth_ft, d.exposure,
    d.x + case when n > 4 then 96 else 0 end, 120 + ((n - 1) % 4) * 90, 80, 70
  from (values ('A', 45, 15, 8, 1, 100), ('B', 45, 15, 9, 2, 410), ('C', 65, 24, 12, 3, 720))
    as d(dock, length_ft, beam_ft, depth_ft, exposure, x), generate_series(1, 8) as n;

  insert into public.boats (marina_id, name, length_ft, beam_ft, draft_ft, owner_name, owner_phone, owner_email, owner_lang, slip_id)
  select v_marina, b.name, b.length_ft, b.beam_ft, b.draft_ft, b.owner, '+1 555-01' || lpad(b.n::text, 2, '0'),
    'owner' || b.n || '@example.com', b.lang, s.id
  from (values
    (1, 'A1', 'Second Wind', 34, 11.5, 5, 'Grace Miller', 'en'),
    (2, 'A3', 'La Perla', 38, 12.5, 4.5, 'Rosa Medina', 'es'),
    (3, 'A6', 'Blue Heron', 42, 14, 6, 'Tom Becker', 'en'),
    (4, 'A8', 'Sol y Sal', 30, 10, 3, 'Luis Ortega', 'es'),
    (5, 'B1', 'Wanderlust', 40, 13, 6.5, 'Priya Shah', 'en'),
    (6, 'B2', 'Marea Alta', 36, 12, 4, 'Elena Vargas', 'es'),
    (7, 'B4', 'Night Heron', 44, 14.5, 5.5, 'Owen Clark', 'en'),
    (8, 'B5', 'Caribe Azul', 33, 11, 3.5, 'Marco Rivas', 'es'),
    (9, 'B7', 'Sea Biscuit', 28, 9.5, 2.5, 'Hannah Lee', 'en'),
    (10, 'C1', 'Odyssey', 62, 18, 6, 'James Porter', 'en'),
    (11, 'C2', 'Dos Mares', 48, 23.5, 4, 'Camila Torres', 'es'),
    (12, 'C3', 'Resolute', 43, 14, 7, 'Dana Whitfield', 'en'),
    (13, 'C4', 'Brisa', 39, 13, 6, 'Andrés Molina', 'es'),
    (14, 'C6', 'Pelican Post', 35, 12, 3.5, 'Ruth Coleman', 'en'),
    (15, 'C7', 'Estrella', 41, 13.5, 8.5, 'Isabel Cruz', 'es'),
    (16, 'C8', 'Tradewind', 37, 12.5, 5.5, 'Ben Foster', 'en')
  ) as b(n, slip, name, length_ft, beam_ft, draft_ft, owner, lang)
  join public.slips s on s.marina_id = v_marina and s.code = b.slip;
  return v_marina;
end $$;
revoke execute on function public.start_demo() from public, anon;
grant execute on function public.start_demo() to authenticated;
