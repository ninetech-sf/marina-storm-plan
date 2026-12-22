-- The fleet query named a column two tables have, so no new demo could start.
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
    l.length_ft, least(round(l.length_ft * (0.29 + (n * 5 % 6) * 0.01), 1), s.beam_ft - 0.5), least(2.5 + (n * 7 % 11) * 0.5, s.depth_ft),
    (string_to_array('Grace,Tom,Priya,Owen,Hannah,James,Dana,Ruth,Ben,Nora,Paul,Alice,Mark,June,Rosa,Luis,Elena,Marco,Camila,Andrés,Isabel,Diego,Lucía,Mateo,Sofía,Javier,Valeria,Hugo', ','))[1 + n % 28]
      || ' ' || (string_to_array('Miller,Medina,Becker,Ortega,Shah,Vargas,Clark,Rivas,Lee,Torres,Porter,Molina,Coleman,Cruz,Foster,Reyes,Walsh,Navarro,Hughes,Santos,Grant,Pagán,Wells,Fuentes', ','))[1 + n * 5 % 24],
    '+1 555-01' || lpad(n::text, 2, '0'), 'owner' || n || '@example.com', case when n % 28 < 14 then 'en' else 'es' end, s.id
  from (
    select *, (row_number() over (order by left(code, 1), substr(code, 2)::integer))::integer as n
    from public.slips
    where marina_id = v_marina and not code = any (string_to_array('A3,A6,A9,A12,A15,B2,B5,B8,B11,B14,B16,C4,C8,C12,C15,D4,D8,D12,D15,E4,E8,E12,E15,'
      || 'F2,F5,F7,F10,F13,F16,G1,G4,G6,G9,G11,G14,G16,H2,H3,H6,H8,H10,H12,H14,H16', ','))
  ) s, lateral (select floor(s.length_ft * (0.62 + (s.n * 7 % 36) * 0.01)) as length_ft) l;
  return v_marina;
end $$;
