-- A marina can also be drawn on its own plan: the plan is the background and every slip goes where it was placed.
alter table public.slips add column map_rotation numeric not null default 0; -- degrees, around its centre

-- Only the functions below read or write it. The plan is always 1000 units wide.
create table public.marina_plans (
  marina_id uuid primary key references public.marinas(id) on delete cascade,
  image bytea not null check (octet_length(image) <= 400000),
  height integer not null check (height between 200 and 4000)
);
alter table public.marina_plans enable row level security;
revoke all on public.marina_plans from anon, authenticated;

create function private.new_marina(p_name text, p_timezone text) returns uuid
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
  return v_marina;
end $$;

create or replace function public.create_marina(p_name text, p_timezone text, p_docks jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_marina uuid := private.new_marina(p_name, p_timezone);
begin
  perform private.draw_slips(v_marina, p_docks);
  return v_marina;
end $$;

create function public.create_marina_from_plan(p_name text, p_timezone text, p_docks jsonb, p_image text, p_height integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_marina uuid := private.new_marina(p_name, p_timezone);
  v_image bytea;
begin
  begin
    v_image := decode(p_image, 'base64');
  exception when data_exception then raise exception 'INVALID_PLAN';
  end;
  -- Only JPEG, which the app makes from any picture or PDF and which cannot carry a script.
  if v_image is null or octet_length(v_image) > 400000 or substring(v_image from 1 for 3) <> '\xffd8ff'::bytea
    or (p_height between 200 and 4000) is not true then
    raise exception 'INVALID_PLAN';
  end if;
  if pg_catalog.pg_database_size(current_database()) > 700000000 then raise exception 'PHOTOS_FULL'; end if;
  insert into public.marina_plans (marina_id, image, height) values (v_marina, v_image, p_height);

  if jsonb_typeof(p_docks) is distinct from 'array' or jsonb_array_length(p_docks) not between 1 and 12 then
    raise exception 'INVALID_DOCKS';
  end if;
  begin
    if exists (
      select 1 from jsonb_array_elements(p_docks) as o(dock),
        jsonb_to_record(o.dock) as r(length_ft numeric, beam_ft numeric, depth_ft numeric, spots jsonb)
      where (r.length_ft <= 400 and r.beam_ft <= 100 and r.depth_ft <= 100
        and jsonb_typeof(r.spots) = 'array' and jsonb_array_length(r.spots) between 1 and 40) is not true) then
      raise exception 'INVALID_DOCKS';
    end if;
    if exists (
      select 1 from jsonb_array_elements(p_docks) as o(dock), jsonb_array_elements(o.dock -> 'spots') as p(spot),
        jsonb_to_record(p.spot) as r(x numeric, y numeric, w numeric, h numeric, r numeric)
      where (r.w between 1 and 1000 and r.h between 1 and 1000 and r.r between -360 and 360
        and r.x + r.w / 2 between 0 and 1000 and r.y + r.h / 2 between 0 and p_height) is not true) then
      raise exception 'INVALID_DOCKS';
    end if;
    insert into public.slips (marina_id, code, length_ft, beam_ft, depth_ft, exposure, map_x, map_y, map_width, map_height, map_rotation)
    select v_marina, chr(64 + o.n::integer) || p.n, d.length_ft, d.beam_ft, d.depth_ft, d.exposure, r.x, r.y, r.w, r.h, r.r
    from jsonb_array_elements(p_docks) with ordinality as o(dock, n),
      jsonb_to_record(o.dock) as d(length_ft numeric, beam_ft numeric, depth_ft numeric, exposure smallint),
      jsonb_array_elements(o.dock -> 'spots') with ordinality as p(spot, n),
      jsonb_to_record(p.spot) as r(x numeric, y numeric, w numeric, h numeric, r numeric);
  exception when data_exception or check_violation or not_null_violation then raise exception 'INVALID_DOCKS';
  end;
  return v_marina;
end $$;

create function public.get_marina_plan(p_marina uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_member(p_marina) then raise exception 'NOT_FOUND'; end if;
  return (select jsonb_build_object('image', translate(encode(image, 'base64'), E'\n', ''), 'height', height)
    from public.marina_plans where marina_id = p_marina);
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_marinas() to authenticated;
revoke execute on function public.create_marina_from_plan, public.get_marina_plan from public, anon;
grant execute on function public.create_marina_from_plan, public.get_marina_plan to authenticated;
