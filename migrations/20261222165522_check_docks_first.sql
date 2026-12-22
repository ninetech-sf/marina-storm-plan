-- Postgres evaluated the old in-query size check for every dock, valid or not, and refused them all.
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
  if jsonb_typeof(p_docks) is distinct from 'array' or jsonb_array_length(p_docks) not between 1 and 6 then
    raise exception 'INVALID_DOCKS';
  end if;
  begin
    insert into public.marinas (name, timezone, owner_id) values (trim(p_name), p_timezone, v_user) returning id into v_marina;
  exception when unique_violation then raise exception 'MARINA_EXISTS';
  end;
  insert into public.marina_members (marina_id, user_id) values (v_marina, v_user);

  -- Docks are lettered in the order given and drawn from land to open water. Slips run along both sides.
  begin
    if exists (
      select 1 from jsonb_array_elements(p_docks) as o(dock),
        jsonb_to_record(o.dock) as r(slips integer, length_ft numeric, beam_ft numeric, depth_ft numeric)
      where (r.slips between 1 and 24 and r.length_ft <= 400 and r.beam_ft <= 100 and r.depth_ft <= 100) is not true) then
      raise exception 'INVALID_DOCKS';
    end if;
    insert into public.slips (marina_id, code, length_ft, beam_ft, depth_ft, exposure, map_x, map_y, map_width, map_height)
    select v_marina, chr(64 + d.n::integer) || i, d.length_ft, d.beam_ft, d.depth_ft, d.exposure,
      100 + (d.place - 1) * 310 + case when i > ceil(d.slips / 2.0) then 96 else 0 end,
      120 + ((i - 1) % ceil(d.slips / 2.0)::integer) * 90, 80, 70
    from (
      select o.n, r.*, row_number() over (order by r.exposure, o.n) as place
      from jsonb_array_elements(p_docks) with ordinality as o(dock, n),
        jsonb_to_record(o.dock) as r(slips integer, length_ft numeric, beam_ft numeric, depth_ft numeric, exposure smallint)
    ) as d, generate_series(1, d.slips) as i;
  exception when data_exception or check_violation or not_null_violation then raise exception 'INVALID_DOCKS';
  end;
  return v_marina;
end $$;

