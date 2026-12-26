-- Demos have their own space, apart from real marinas, and the oldest ones make room for the new.
create function private.demo_limits(out demos integer, out photo_bytes bigint) language sql immutable set search_path = ''
  as $$ select 200, 50000000::bigint $$;

drop trigger marinas_clear_old_demos on public.marinas;
drop trigger marinas_guard_demo_space on public.marinas;
drop function private.clear_old_demos();
drop function private.guard_demo_space();

-- A demo lasts 14 days, or an hour when all places are taken.
create function private.make_room_for_demo() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_max integer := (select demos from private.demo_limits());
  v_full boolean := (select count(*) from public.marinas where demo_owner is not null) >= v_max;
begin
  if exists (select 1 from public.marinas where demo_owner = new.demo_owner) then return new; end if;
  delete from public.marinas where id in (
    select id from public.marinas
    where demo_owner is not null and created_at < now() - case when v_full then interval '1 hour' else interval '14 days' end
    order by created_at limit 20 for update skip locked);
  if (select count(*) from public.marinas where demo_owner is not null) >= v_max then raise exception 'DEMO_FULL'; end if;
  return new;
end $$;
create trigger marinas_make_room_for_demo before insert on public.marinas
  for each row when (new.demo_owner is not null) execute function private.make_room_for_demo();

create function private.make_room_for_demo_photo() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.marinas where id = new.marina_id and demo_owner is not null)
    and (select coalesce(sum(octet_length(f.image)), 0) from public.boat_photos f join public.marinas m on m.id = f.marina_id
      where m.demo_owner is not null) + octet_length(new.image) > (select photo_bytes from private.demo_limits()) then
    delete from public.boat_photos where id in (
      select f.id from public.boat_photos f join public.marinas m on m.id = f.marina_id
      where m.demo_owner is not null order by f.created_at limit 10 for update of f skip locked);
  end if;
  return new;
end $$;
create trigger boat_photos_make_room before insert on public.boat_photos
  for each row execute function private.make_room_for_demo_photo();

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_marinas() to authenticated;
