-- A marina brings its boats from another system in one go, all or none.
create function private.check_boat(p_name text, p_length_ft numeric, p_beam_ft numeric, p_draft_ft numeric,
  p_owner_name text, p_owner_phone text, p_owner_lang text) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if not private.is_clean_text(p_name, 80) or not private.is_clean_text(p_owner_name, 120) then raise exception 'INVALID_NAME'; end if;
  if nullif(trim(p_owner_phone), '') !~ '^\+?[0-9 ().-]{7,24}$' then raise exception 'INVALID_PHONE'; end if;
  if coalesce(p_length_ft, 0) not between 1 and 400 or coalesce(p_beam_ft, 0) not between 1 and 100
    or coalesce(p_draft_ft, -1) not between 0 and 100 then
    raise exception 'INVALID_SIZE';
  end if;
  if p_owner_lang is null or p_owner_lang not in ('en', 'es', 'pt', 'fr', 'zh') then raise exception 'INVALID_LANGUAGE'; end if;
end $$;

create or replace function public.add_boat(p_marina uuid, p_slip uuid, p_name text, p_length_ft numeric, p_beam_ft numeric, p_draft_ft numeric,
  p_owner_name text, p_owner_phone text, p_owner_lang text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_boat uuid;
begin
  if not private.is_member(p_marina) then raise exception 'NOT_FOUND'; end if;
  perform private.check_boat(p_name, p_length_ft, p_beam_ft, p_draft_ft, p_owner_name, p_owner_phone, p_owner_lang);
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

-- Without a slip, a boat waits off the map until someone places it. That cannot happen during a storm.
create function public.import_boats(p_marina uuid, p_boats jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  b record;
  v_count integer := 0;
begin
  if not private.is_member(p_marina) then raise exception 'NOT_FOUND'; end if;
  if jsonb_typeof(p_boats) is distinct from 'array' then raise exception 'INVALID_FILE'; end if;
  perform 1 from public.marinas where id = p_marina for update;
  if exists (select 1 from public.storms where marina_id = p_marina and status = 'active') then raise exception 'STORM_ALREADY_ACTIVE'; end if;
  if jsonb_array_length(p_boats) + (select count(*) from public.boats where marina_id = p_marina) > 300 then raise exception 'TOO_MANY'; end if;
  for b in select * from jsonb_to_recordset(p_boats) as r(name text, length_ft numeric, beam_ft numeric, draft_ft numeric,
    owner_name text, owner_phone text, owner_lang text, slip_id uuid) loop
    perform private.check_boat(b.name, b.length_ft, b.beam_ft, b.draft_ft, b.owner_name, b.owner_phone, b.owner_lang);
    -- Sending the same file again must not double the fleet.
    if exists (select 1 from public.boats where marina_id = p_marina
      and lower(name) = lower(trim(b.name)) and lower(owner_name) = lower(trim(b.owner_name))) then
      raise exception 'BOAT_EXISTS';
    end if;
    if b.slip_id is not null then
      perform private.check_berth(p_marina, b.slip_id, b.length_ft, b.beam_ft, b.draft_ft);
    end if;
    insert into public.boats (marina_id, slip_id, name, length_ft, beam_ft, draft_ft, owner_name, owner_phone, owner_lang)
      values (p_marina, b.slip_id, trim(b.name), b.length_ft, b.beam_ft, b.draft_ft, trim(b.owner_name), nullif(trim(b.owner_phone), ''), b.owner_lang);
    v_count := v_count + 1;
  end loop;
  return v_count;
exception when data_exception then raise exception 'INVALID_FILE';
end $$;

revoke execute on all functions in schema private from public;
grant execute on function private.my_marinas() to authenticated;
revoke execute on function public.import_boats from public, anon;
grant execute on function public.import_boats to authenticated;
