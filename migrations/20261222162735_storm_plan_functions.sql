-- Staff functions check membership first and answer NOT_FOUND to outsiders, so ids cannot be probed.
create function private.is_member(p_marina uuid) returns boolean language sql stable security definer set search_path = ''
  as $$ select exists (select 1 from public.marina_members where marina_id = p_marina and user_id = auth.uid()) $$;

-- Locks the storm, so closing it and changing it cannot overlap.
create function private.lock_active_storm(p_storm uuid) returns public.storms language plpgsql security definer set search_path = '' as $$
declare v_storm public.storms;
begin
  select * into v_storm from public.storms where id = p_storm for update;
  if v_storm.id is null then raise exception 'NOT_FOUND'; end if;
  if v_storm.status <> 'active' then raise exception 'STORM_CLOSED'; end if;
  return v_storm;
end $$;

create function private.check_move(p_storm uuid, p_boat uuid, p_to uuid) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_boat public.boats;
  v_from public.slips;
  v_to public.slips;
begin
  select b.* into v_boat from public.boats b join public.storms s on s.marina_id = b.marina_id
    where b.id = p_boat and s.id = p_storm;
  select * into v_to from public.slips where id = p_to and marina_id = v_boat.marina_id;
  select * into v_from from public.slips where id = v_boat.slip_id;
  if v_to.id is null or v_from.id is null then raise exception 'NOT_FOUND'; end if;
  if exists (select 1 from public.boat_plans where storm_id = p_storm and boat_id = p_boat and response = 'leave') then
    raise exception 'BOAT_LEAVING';
  end if;
  if v_boat.length_ft > v_to.length_ft or v_boat.beam_ft > v_to.beam_ft or v_boat.draft_ft > v_to.depth_ft then
    raise exception 'DOES_NOT_FIT';
  end if;
  if exists (select 1 from public.boats where slip_id = p_to) then raise exception 'SLIP_TAKEN'; end if;
  if v_to.exposure >= v_from.exposure then raise exception 'NOT_SAFER'; end if;
end $$;

create function public.activate_storm(p_marina uuid, p_name text, p_arrives_at timestamptz) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_storm uuid;
begin
  if not private.is_member(p_marina) then raise exception 'NOT_FOUND'; end if;
  begin
    insert into public.storms (marina_id, name, arrives_at) values (p_marina, trim(p_name), p_arrives_at)
      returning id into v_storm;
  exception when unique_violation then raise exception 'STORM_ALREADY_ACTIVE';
  end;
  insert into public.boat_plans (marina_id, storm_id, boat_id)
    select marina_id, v_storm, id from public.boats where marina_id = p_marina and slip_id is not null;
  return v_storm;
end $$;

create function public.close_storm(p_storm uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.storms where id = p_storm and private.is_member(marina_id)) then
    raise exception 'NOT_FOUND';
  end if;
  perform private.lock_active_storm(p_storm);
  update public.storms set status = 'closed' where id = p_storm;
end $$;

-- Replaces the open proposals. Approved moves stay.
create function public.propose_moves(p_storm uuid, p_moves jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_storm public.storms;
  v_move record;
begin
  if not exists (select 1 from public.storms where id = p_storm and private.is_member(marina_id)) then
    raise exception 'NOT_FOUND';
  end if;
  v_storm := private.lock_active_storm(p_storm);
  delete from public.boat_moves where storm_id = p_storm and status = 'proposed';
  for v_move in select * from jsonb_to_recordset(p_moves) as m(boat_id uuid, to_slip_id uuid) loop
    perform private.check_move(p_storm, v_move.boat_id, v_move.to_slip_id);
    if exists (select 1 from public.boat_moves where storm_id = p_storm and boat_id = v_move.boat_id and status in ('proposed', 'approved')) then
      raise exception 'BOAT_ALREADY_MOVING';
    end if;
    begin
      insert into public.boat_moves (marina_id, storm_id, boat_id, from_slip_id, to_slip_id)
        select v_storm.marina_id, p_storm, id, slip_id, v_move.to_slip_id from public.boats where id = v_move.boat_id;
    exception when unique_violation then raise exception 'SLIP_TAKEN';
    end;
  end loop;
end $$;

create function private.lock_move(p_move uuid) returns public.boat_moves language plpgsql security definer set search_path = '' as $$
declare v_move public.boat_moves;
begin
  select * into v_move from public.boat_moves where id = p_move;
  if v_move.id is null or not private.is_member(v_move.marina_id) then raise exception 'NOT_FOUND'; end if;
  perform private.lock_active_storm(v_move.storm_id);
  -- Read again: it may have changed while waiting for the storm.
  select * into v_move from public.boat_moves where id = p_move;
  if v_move.id is null then raise exception 'NOT_FOUND'; end if;
  return v_move;
end $$;

create function public.decide_move(p_move uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_move public.boat_moves := private.lock_move(p_move);
begin
  if v_move.status <> 'proposed' then raise exception 'NOT_PROPOSED'; end if;
  if p_approve then perform private.check_move(v_move.storm_id, v_move.boat_id, v_move.to_slip_id); end if;
  update public.boat_moves set status = case when p_approve then 'approved' else 'rejected' end,
    decided_by = auth.uid(), decided_at = now() where id = p_move;
end $$;

create function public.complete_move(p_move uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_move public.boat_moves := private.lock_move(p_move);
begin
  if v_move.status <> 'approved' then raise exception 'NOT_APPROVED'; end if;
  perform private.check_move(v_move.storm_id, v_move.boat_id, v_move.to_slip_id);
  update public.boats set slip_id = v_move.to_slip_id where id = v_move.boat_id;
  update public.boat_moves set status = 'done', done_at = now() where id = p_move;
end $$;

create function public.mark_departed(p_plan uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_plan public.boat_plans;
begin
  select * into v_plan from public.boat_plans where id = p_plan;
  if v_plan.id is null or not private.is_member(v_plan.marina_id) then raise exception 'NOT_FOUND'; end if;
  perform private.lock_active_storm(v_plan.storm_id);
  select * into v_plan from public.boat_plans where id = p_plan;
  if v_plan.response is distinct from 'leave' then raise exception 'NOT_LEAVING'; end if;
  update public.boats set slip_id = null where id = v_plan.boat_id;
  update public.boat_plans set departed_at = coalesce(departed_at, now()), updated_at = now() where id = p_plan;
end $$;

-- The owner's page: only what the link holder needs, never contact details.
create function public.get_owner_plan(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_result jsonb;
begin
  select jsonb_build_object(
    'marina_name', m.name, 'timezone', m.timezone,
    'storm_name', s.name, 'arrives_at', s.arrives_at, 'storm_status', s.status,
    'boat_name', b.name, 'slip_code', sl.code, 'lang', b.owner_lang,
    'response', p.response, 'status', p.status, 'done', p.done,
    'tasks', private.owner_tasks(p.response),
    'task_options', jsonb_build_object('stay', private.owner_tasks('stay'), 'leave', private.owner_tasks('leave')),
    'signed_name', p.signed_name, 'signed_at', p.signed_at, 'departed_at', p.departed_at
  ) into v_result
  from public.boat_plans p
    join public.storms s on s.id = p.storm_id
    join public.marinas m on m.id = p.marina_id
    join public.boats b on b.id = p.boat_id
    left join public.slips sl on sl.id = b.slip_id
  where p.token = p_token;
  if v_result is null then raise exception 'NOT_FOUND'; end if;
  return v_result;
end $$;

create function public.submit_owner_plan(p_token text, p_response text, p_done text[], p_signed_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_plan public.boat_plans;
  v_tasks text[] := private.owner_tasks(p_response);
  v_name text := nullif(trim(p_signed_name), '');
  v_same boolean;
begin
  select * into v_plan from public.boat_plans where token = p_token;
  if v_plan.id is null then raise exception 'NOT_FOUND'; end if;
  perform private.lock_active_storm(v_plan.storm_id);
  select * into v_plan from public.boat_plans where id = v_plan.id;
  if v_plan.departed_at is not null then raise exception 'ALREADY_DEPARTED'; end if;
  if v_tasks is null then raise exception 'INVALID_RESPONSE'; end if;
  if p_done is null or not p_done <@ v_tasks then raise exception 'INVALID_TASK'; end if;
  if length(v_name) > 120 then raise exception 'INVALID_NAME'; end if;

  -- A signature covers one decision: changing it asks for a new one.
  v_same := v_plan.response is not distinct from p_response;
  update public.boat_plans set
    response = p_response,
    done = p_done,
    signed_name = coalesce(v_name, case when v_same then v_plan.signed_name end),
    signed_at = case when v_name is not null then now() when v_same then v_plan.signed_at end,
    updated_at = now()
  where id = v_plan.id;

  if p_response = 'leave' then
    update public.boat_moves set status = 'cancelled'
      where storm_id = v_plan.storm_id and boat_id = v_plan.boat_id and status in ('proposed', 'approved');
  end if;
  return public.get_owner_plan(p_token);
end $$;

revoke execute on all functions in schema private from public;
grant execute on function private.my_marinas() to authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.activate_storm(uuid, text, timestamptz), public.close_storm(uuid),
  public.propose_moves(uuid, jsonb), public.decide_move(uuid, boolean), public.complete_move(uuid),
  public.mark_departed(uuid) to authenticated;
grant execute on function public.get_owner_plan(text), public.submit_owner_plan(text, text, text[], text) to anon, authenticated;
