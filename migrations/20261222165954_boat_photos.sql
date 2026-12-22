-- Before and after photos, kept with the plan as evidence for the owner's insurance.
create table public.boat_photos (
  id uuid primary key default gen_random_uuid(),
  marina_id uuid not null references public.marinas(id) on delete cascade,
  plan_id uuid not null references public.boat_plans(id) on delete cascade,
  stage text not null check (stage in ('before', 'after')),
  image bytea not null check (octet_length(image) <= 300000),
  created_at timestamptz not null default now()
);
create index boat_photos_plan_idx on public.boat_photos (plan_id);
create index boat_photos_marina_idx on public.boat_photos (marina_id);
-- No policy and no grant: photos are read only through the functions below.
alter table public.boat_photos enable row level security;

create function private.photos_of(p_plan uuid) returns table (id uuid, stage text, created_at timestamptz, image text)
language sql stable security definer set search_path = '' as $$
  select id, stage, created_at, translate(encode(image, 'base64'), E'\n', '')
  from public.boat_photos where plan_id = p_plan order by stage desc, created_at
$$;

create function public.get_boat_photos(p_plan uuid) returns table (id uuid, stage text, created_at timestamptz, image text)
language sql stable security definer set search_path = '' as $$
  select f.* from public.boat_plans p, private.photos_of(p.id) f where p.id = p_plan and private.is_member(p.marina_id)
$$;

create function public.get_owner_photos(p_token text) returns table (id uuid, stage text, created_at timestamptz, image text)
language sql stable security definer set search_path = '' as $$
  select f.* from public.boat_plans p, private.photos_of(p.id) f where p.token = p_token
$$;

create function public.add_boat_photo(p_plan uuid, p_stage text, p_image text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_plan public.boat_plans;
  v_marina public.marinas;
  v_image bytea;
  v_id uuid;
begin
  select * into v_plan from public.boat_plans where id = p_plan and private.is_member(marina_id);
  if v_plan.id is null then raise exception 'NOT_FOUND'; end if;
  begin
    v_image := decode(p_image, 'base64');
  exception when data_exception then raise exception 'INVALID_PHOTO';
  end;
  -- Only JPEG, which the app makes from any picture and which cannot carry a script.
  if v_image is null or octet_length(v_image) > 300000 or substring(v_image from 1 for 3) <> '\xffd8ff'::bytea
    or p_stage is null or p_stage not in ('before', 'after') then
    raise exception 'INVALID_PHOTO';
  end if;
  perform private.lock_active_storm(v_plan.storm_id);
  select * into v_marina from public.marinas where id = v_plan.marina_id;
  if (select count(*) from public.boat_photos where plan_id = p_plan and stage = p_stage) >= 2 then
    raise exception 'TOO_MANY_PHOTOS';
  end if;
  -- The free database holds 1 GB and stops when full, so photos never get to use it all.
  if (select coalesce(sum(octet_length(image)), 0) from public.boat_photos where marina_id = v_marina.id)
      > (case when v_marina.demo_owner is null then 60000000 else 3000000 end)
    or pg_catalog.pg_database_size(current_database()) > 700000000 then
    raise exception 'PHOTOS_FULL';
  end if;
  insert into public.boat_photos (marina_id, plan_id, stage, image) values (v_marina.id, p_plan, p_stage, v_image) returning id into v_id;
  return v_id;
end $$;

create function public.remove_boat_photo(p_photo uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_storm uuid;
begin
  select p.storm_id into v_storm from public.boat_photos f join public.boat_plans p on p.id = f.plan_id
    where f.id = p_photo and private.is_member(f.marina_id);
  if v_storm is null then raise exception 'NOT_FOUND'; end if;
  perform private.lock_active_storm(v_storm);
  delete from public.boat_photos where id = p_photo;
end $$;

-- Demo visitors cannot fill the database that real marinas depend on.
create function private.guard_demo_space() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if pg_catalog.pg_database_size(current_database()) > 850000000 then raise exception 'DEMO_FULL'; end if;
  return new;
end $$;
create trigger marinas_guard_demo_space before insert on public.marinas
  for each row when (new.demo_owner is not null) execute function private.guard_demo_space();

revoke execute on all functions in schema private from public;
grant execute on function private.my_marinas() to authenticated;
revoke execute on function public.get_boat_photos, public.get_owner_photos, public.add_boat_photo, public.remove_boat_photo from public, anon;
grant execute on function public.get_boat_photos, public.add_boat_photo, public.remove_boat_photo, public.get_owner_photos to authenticated;
grant execute on function public.get_owner_photos to anon;
