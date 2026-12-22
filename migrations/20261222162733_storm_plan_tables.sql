-- Every table carries marina_id. Members read their own marina; all writes go through functions.
create schema private;

create table public.marinas (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  timezone text not null,
  -- Set only on sandbox marinas: one per user, deleted with them.
  demo_owner text unique references auth."user"(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.marina_members (
  marina_id uuid not null references public.marinas(id) on delete cascade,
  user_id text not null references auth."user"(id) on delete cascade,
  primary key (marina_id, user_id)
);
create index marina_members_user_idx on public.marina_members (user_id);

create table public.slips (
  id uuid primary key default gen_random_uuid(),
  marina_id uuid not null references public.marinas(id) on delete cascade,
  code text not null,
  length_ft numeric(5,1) not null check (length_ft > 0),
  beam_ft numeric(5,1) not null check (beam_ft > 0),
  depth_ft numeric(5,1) not null check (depth_ft > 0),
  exposure smallint not null check (exposure between 1 and 3), -- 1 protected, 3 exposed
  map_x numeric not null,
  map_y numeric not null,
  map_width numeric not null,
  map_height numeric not null,
  unique (marina_id, code),
  unique (marina_id, id)
);

create table public.boats (
  id uuid primary key default gen_random_uuid(),
  marina_id uuid not null references public.marinas(id) on delete cascade,
  name text not null,
  length_ft numeric(5,1) not null check (length_ft > 0),
  beam_ft numeric(5,1) not null check (beam_ft > 0),
  draft_ft numeric(5,1) not null check (draft_ft >= 0),
  owner_name text not null,
  owner_phone text,
  owner_email text,
  owner_lang text not null default 'en' check (owner_lang in ('en', 'es')),
  slip_id uuid unique, -- one boat per slip; null once it has left
  unique (marina_id, id),
  foreign key (marina_id, slip_id) references public.slips (marina_id, id)
);
create index boats_slip_idx on public.boats (marina_id, slip_id);

create table public.storms (
  id uuid primary key default gen_random_uuid(),
  marina_id uuid not null references public.marinas(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  arrives_at timestamptz not null,
  status text not null default 'active' check (status in ('active', 'closed')),
  created_at timestamptz not null default now(),
  unique (marina_id, id)
);
create unique index storms_one_active on public.storms (marina_id) where status = 'active';

-- The single list of what an owner must do for each decision.
create function private.owner_tasks(p_response text) returns text[] language sql immutable set search_path = ''
  as $$ select case p_response
    when 'stay' then array['double_lines', 'chafe_gear', 'fenders', 'remove_canvas', 'clear_deck', 'bilge_battery', 'unplug_power', 'close_seacocks']
    when 'leave' then array['destination_confirmed', 'crew_confirmed', 'fuel_ready']
  end $$;

create table public.boat_plans (
  id uuid primary key default gen_random_uuid(),
  marina_id uuid not null references public.marinas(id) on delete cascade,
  storm_id uuid not null,
  boat_id uuid not null,
  token text not null unique
    default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  response text check (response in ('stay', 'leave')),
  done text[] not null default '{}',
  signed_name text,
  signed_at timestamptz,
  departed_at timestamptz,
  updated_at timestamptz not null default now(),
  status text not null generated always as (case
    when response is null then 'no_response'
    when signed_at is not null and private.owner_tasks(response) <@ done then 'ready'
    else 'in_progress'
  end) stored,
  unique (storm_id, boat_id),
  check (response is null or done <@ private.owner_tasks(response)),
  check ((signed_name is null) = (signed_at is null)),
  foreign key (marina_id, storm_id) references public.storms (marina_id, id) on delete cascade,
  foreign key (marina_id, boat_id) references public.boats (marina_id, id) on delete cascade
);
create index boat_plans_storm_idx on public.boat_plans (marina_id, storm_id);
create index boat_plans_boat_idx on public.boat_plans (marina_id, boat_id);

create table public.boat_moves (
  id uuid primary key default gen_random_uuid(),
  marina_id uuid not null references public.marinas(id) on delete cascade,
  storm_id uuid not null,
  boat_id uuid not null,
  from_slip_id uuid not null,
  to_slip_id uuid not null,
  status text not null default 'proposed'
    check (status in ('proposed', 'approved', 'rejected', 'cancelled', 'done')),
  decided_by text references auth."user"(id) on delete set null,
  decided_at timestamptz,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (marina_id, storm_id) references public.storms (marina_id, id) on delete cascade,
  foreign key (marina_id, boat_id) references public.boats (marina_id, id) on delete cascade,
  foreign key (marina_id, from_slip_id) references public.slips (marina_id, id) on delete cascade,
  foreign key (marina_id, to_slip_id) references public.slips (marina_id, id) on delete cascade
);
create index boat_moves_storm_idx on public.boat_moves (marina_id, storm_id);
create index boat_moves_boat_idx on public.boat_moves (marina_id, boat_id);
create index boat_moves_from_idx on public.boat_moves (marina_id, from_slip_id);
create index boat_moves_to_idx on public.boat_moves (marina_id, to_slip_id);
create index boat_moves_decided_by_idx on public.boat_moves (decided_by);
create unique index boat_moves_one_per_slip on public.boat_moves (storm_id, to_slip_id) where status in ('proposed', 'approved');
create unique index boat_moves_one_per_boat on public.boat_moves (storm_id, boat_id) where status in ('proposed', 'approved');

-- Definer so that the policy on marina_members can read marina_members without recursing.
create function private.my_marinas() returns setof uuid language sql stable security definer set search_path = ''
  as $$ select marina_id from public.marina_members where user_id = (select auth.uid()) $$;
revoke execute on all functions in schema private from public;
grant usage on schema private to authenticated;
grant execute on function private.my_marinas() to authenticated;

alter table public.marinas enable row level security;
alter table public.marina_members enable row level security;
alter table public.slips enable row level security;
alter table public.boats enable row level security;
alter table public.storms enable row level security;
alter table public.boat_plans enable row level security;
alter table public.boat_moves enable row level security;

create policy members_read on public.marinas for select to authenticated using (id in (select private.my_marinas()));
create policy members_read on public.marina_members for select to authenticated using (marina_id in (select private.my_marinas()));
create policy members_read on public.slips for select to authenticated using (marina_id in (select private.my_marinas()));
create policy members_read on public.boats for select to authenticated using (marina_id in (select private.my_marinas()));
create policy members_read on public.storms for select to authenticated using (marina_id in (select private.my_marinas()));
create policy members_read on public.boat_plans for select to authenticated using (marina_id in (select private.my_marinas()));
create policy members_read on public.boat_moves for select to authenticated using (marina_id in (select private.my_marinas()));

grant select on public.marinas, public.marina_members, public.slips, public.boats,
  public.storms, public.boat_plans, public.boat_moves to authenticated;
