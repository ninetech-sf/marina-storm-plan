-- Owners can also read their plan in Portuguese, French or Chinese.
alter table public.boats drop constraint boats_owner_lang_check;
alter table public.boats add constraint boats_owner_lang_check check (owner_lang in ('en', 'es', 'pt', 'fr', 'zh'));

create or replace function public.add_boat(p_marina uuid, p_slip uuid, p_name text, p_length_ft numeric, p_beam_ft numeric, p_draft_ft numeric,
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
  if p_owner_lang is null or p_owner_lang not in ('en', 'es', 'pt', 'fr', 'zh') then raise exception 'INVALID_LANGUAGE'; end if;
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
