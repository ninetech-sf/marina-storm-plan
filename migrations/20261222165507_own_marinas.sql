-- Real marinas: anyone with a confirmed email can create one and keep its boats.
alter table public.marinas add column owner_id text unique references auth."user"(id) on delete cascade;

create function public.create_marina(p_name text, p_timezone text, p_docks jsonb) returns uuid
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
    insert into public.slips (marina_id, code, length_ft, beam_ft, depth_ft, exposure, map_x, map_y, map_width, map_height)
    select v_marina, chr(64 + d.n::integer) || i, d.length_ft, d.beam_ft, d.depth_ft, d.exposure,
      100 + (d.place - 1) * 310 + case when i > ceil(d.slips / 2.0) then 96 else 0 end,
      120 + ((i - 1) % ceil(d.slips / 2.0)::integer) * 90, 80, 70
    from (
      select o.n, r.*, row_number() over (order by r.exposure, o.n) as place
      from jsonb_array_elements(p_docks) with ordinality as o(dock, n),
        jsonb_to_record(o.dock) as r(slips integer, length_ft numeric, beam_ft numeric, depth_ft numeric, exposure smallint)
    ) as d, generate_series(1, case when d.slips between 1 and 24 and d.length_ft <= 400 and d.beam_ft <= 100 and d.depth_ft <= 100
      then d.slips else 1 / 0 end) as i;
  exception when data_exception or check_violation or not_null_violation then raise exception 'INVALID_DOCKS';
  end;
  return v_marina;
end $$;

create function public.delete_marina(p_marina uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.marinas where id = p_marina and owner_id = auth.uid();
  if not found then raise exception 'NOT_FOUND'; end if;
end $$;

-- A slip is free when no boat is in it and no pending move is waiting for it.
create function private.check_berth(p_marina uuid, p_slip uuid, p_length numeric, p_beam numeric, p_draft numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare v_slip public.slips;
begin
  select * into v_slip from public.slips where id = p_slip and marina_id = p_marina for update;
  if v_slip.id is null then raise exception 'NOT_FOUND'; end if;
  if p_length > v_slip.length_ft or p_beam > v_slip.beam_ft or p_draft > v_slip.depth_ft then
    raise exception 'DOES_NOT_FIT';
  end if;
  if exists (select 1 from public.boats where slip_id = p_slip) or exists (
    select 1 from public.boat_moves m join public.storms s on s.id = m.storm_id
    where m.to_slip_id = p_slip and m.status in ('proposed', 'approved') and s.status = 'active') then
    raise exception 'SLIP_TAKEN';
  end if;
end $$;

create function public.add_boat(p_marina uuid, p_slip uuid, p_name text, p_length_ft numeric, p_beam_ft numeric, p_draft_ft numeric,
  p_owner_name text, p_owner_phone text, p_owner_lang text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_boat uuid;
begin
  if not private.is_member(p_marina) then raise exception 'NOT_FOUND'; end if;
  if not private.is_clean_text(p_name, 80) or not private.is_clean_text(p_owner_name, 120) then raise exception 'INVALID_NAME'; end if;
  if nullif(trim(p_owner_phone), '') !~ '^\+?[0-9 ().-]{7,24}$' then raise exception 'INVALID_PHONE'; end if;
  if coalesce(p_length_ft, 0) not between 1 and 400 or coalesce(p_beam_ft, 0) not between 1 and 100
    or coalesce(p_draft_ft, -1) not between 0 and 100 then
    raise exception 'INVALID_SIZE';
  end if;
  if p_owner_lang is null or p_owner_lang not in ('en', 'es') then raise exception 'INVALID_LANGUAGE'; end if;
  -- One at a time per marina, so the limit holds and an active storm cannot appear halfway.
  perform 1 from public.marinas where id = p_marina for update;
  if (select count(*) from public.boats where marina_id = p_marina) >= 300 then raise exception 'TOO_MANY'; end if;
  perform private.check_berth(p_marina, p_slip, p_length_ft, p_beam_ft, p_draft_ft);
  insert into public.boats (marina_id, slip_id, name, length_ft, beam_ft, draft_ft, owner_name, owner_phone, owner_lang)
    values (p_marina, p_slip, trim(p_name), p_length_ft, p_beam_ft, p_draft_ft, trim(p_owner_name), nullif(trim(p_owner_phone), ''), p_owner_lang)
    returning id into v_boat;
  insert into public.boat_plans (marina_id, storm_id, boat_id)
    select marina_id, id, v_boat from public.storms where marina_id = p_marina and status = 'active';
  return v_boat;
end $$;

create function public.remove_boat(p_boat uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.boats where id = p_boat and private.is_member(marina_id);
  if not found then raise exception 'NOT_FOUND'; end if;
end $$;

-- Brings back a boat that left. During a storm its plan says it is away, so it waits until the storm closes.
create function public.berth_boat(p_boat uuid, p_slip uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_boat public.boats;
begin
  select * into v_boat from public.boats where id = p_boat and private.is_member(marina_id) for update;
  if v_boat.id is null then raise exception 'NOT_FOUND'; end if;
  if exists (select 1 from public.storms where marina_id = v_boat.marina_id and status = 'active') then
    raise exception 'STORM_ACTIVE';
  end if;
  perform private.check_berth(v_boat.marina_id, p_slip, v_boat.length_ft, v_boat.beam_ft, v_boat.draft_ft);
  update public.boats set slip_id = p_slip where id = p_boat;
end $$;

revoke execute on all functions in schema private from public;
grant execute on function private.my_marinas() to authenticated;
revoke execute on function public.create_marina, public.delete_marina, public.add_boat, public.remove_boat, public.berth_boat from public, anon;
grant execute on function public.create_marina, public.delete_marina, public.add_boat, public.remove_boat, public.berth_boat to authenticated;
