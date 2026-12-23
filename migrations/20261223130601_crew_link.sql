-- A link for the dock crew: it shows the approved moves of the active storm and marks them as done, nothing else.
-- It belongs to the marina, so a crew can install it once and open it in the next storm.
alter table public.marinas add column crew_token text unique;

create function public.set_crew_link(p_marina uuid, p_on boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare v_token text := case when p_on then replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') end;
begin
  if not private.is_member(p_marina) then raise exception 'NOT_FOUND'; end if;
  update public.marinas set crew_token = v_token where id = p_marina;
  return v_token;
end $$;

create function public.get_crew_plan(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_result jsonb;
begin
  select jsonb_build_object(
    'marina_name', m.name, 'timezone', m.timezone,
    'storm_name', s.name, 'arrives_at', s.arrives_at,
    'moves', (
      -- The most exposed and largest boats go first.
      select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'boat', b.name, 'from', a.code, 'to', z.code,
        'length_ft', b.length_ft, 'beam_ft', b.beam_ft, 'draft_ft', b.draft_ft, 'status', v.status, 'done_at', v.done_at)
        order by a.exposure desc, b.length_ft desc, b.name), '[]')
      from public.boat_moves v join public.boats b on b.id = v.boat_id
        join public.slips a on a.id = v.from_slip_id join public.slips z on z.id = v.to_slip_id
      where v.storm_id = s.id and v.status in ('approved', 'done'))
  ) into v_result
  from public.marinas m left join public.storms s on s.marina_id = m.id and s.status = 'active'
  where m.crew_token = p_token;
  if v_result is null then raise exception 'NOT_FOUND'; end if;
  return v_result;
end $$;

create function private.finish_move(p_move public.boat_moves, p_at timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_move.status <> 'approved' then raise exception 'NOT_APPROVED'; end if;
  perform private.check_move(p_move.storm_id, p_move.boat_id, p_move.to_slip_id);
  update public.boats set slip_id = p_move.to_slip_id where id = p_move.boat_id;
  update public.boat_moves set status = 'done', done_at = p_at where id = p_move.id;
end $$;

create or replace function public.complete_move(p_move uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.finish_move(private.lock_move(p_move), now());
end $$;

-- A phone without signal sends its moves later, maybe twice: the first one counts, with the time it really happened.
create function public.complete_crew_move(p_token text, p_move uuid, p_done_at timestamptz) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_move public.boat_moves;
begin
  select v.* into v_move from public.boat_moves v join public.marinas m on m.id = v.marina_id
    where v.id = p_move and m.crew_token = p_token;
  if v_move.id is null then raise exception 'NOT_FOUND'; end if;
  perform private.lock_active_storm(v_move.storm_id);
  -- Read again: it may have changed while waiting for the storm.
  select * into v_move from public.boat_moves where id = p_move;
  if v_move.id is null then raise exception 'NOT_FOUND'; end if;
  if v_move.status <> 'done' then
    perform private.finish_move(v_move, least(now(), greatest(coalesce(p_done_at, now()), v_move.decided_at)));
  end if;
  return public.get_crew_plan(p_token);
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_marinas() to authenticated;
revoke execute on function public.set_crew_link, public.get_crew_plan, public.complete_crew_move from public, anon, authenticated;
grant execute on function public.set_crew_link to authenticated;
grant execute on function public.get_crew_plan, public.complete_crew_move to anon, authenticated;
