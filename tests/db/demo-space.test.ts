import { afterAll, beforeAll, expect, it } from "vitest";
import { rehearse, removeUser, signUp, type Api } from "./api";

let host: Api;
let visitor: Api;
let marina: string;

beforeAll(async () => {
  [host, visitor] = await Promise.all([signUp("full-host"), signUp("full-visitor")]);
  marina = (await host.rpc<string>("start_demo")).body;
});
afterAll(() => [host, visitor].forEach((u) => u && removeUser(u)));

const limits = (demos: string, photoBytes: string) => `
  execute format('create or replace function private.demo_limits(out demos integer, out photo_bytes bigint)
    language sql immutable set search_path = '''' as %L', format('select %s, %s::bigint', ${demos}, ${photoBytes}));`;

/** Makes the demo area exactly full, with every other demo opened just now, and lets the visitor open one. */
const openWhenFull = (hostAge: string, who: () => Api) => rehearse("n integer;", `
  lock table public.marinas in exclusive mode;
  update public.marinas set created_at = now() where demo_owner is not null;
  update public.marinas set created_at = now() - interval '${hostAge}' where id = '${marina}';
  select count(*) into n from public.marinas where demo_owner is not null;
  ${limits("n", "1000")}
  begin
    insert into public.marinas (name, timezone, demo_owner) select 'New', 'UTC', id from auth."user" where email = '${who().email}'
      on conflict (demo_owner) do nothing;
    result := 'opened';
  exception when raise_exception then result := sqlerrm;
  end;
  result := result || case when exists (select 1 from public.marinas where id = '${marina}') then ', host kept' else ', host gone' end;`);

it("makes room by letting go of a demo opened hours ago", () => expect(openWhenFull("2 hours", () => visitor)).toBe("opened, host gone"));
it("never takes a demo someone may still be using", () => expect(openWhenFull("30 minutes", () => visitor)).toBe("DEMO_FULL, host kept"));
it("lets people back into their own demo when it is full", () => expect(openWhenFull("30 minutes", () => host)).toBe("opened, host kept"));

it("gives up the oldest demo photos when their space is full, and never a real marina's", () => {
  const photo = (plan: string, age: string) => `insert into public.boat_photos (marina_id, plan_id, stage, image, created_at)
    select marina_id, id, 'before', '\\xffd8ff'::bytea, now() - interval '${age}' from public.boat_plans where id = ${plan};`;
  expect(rehearse("n integer; demo uuid; own uuid; own_plan uuid;", `
    lock table public.boat_photos in exclusive mode;
    delete from public.boat_photos where marina_id in (select id from public.marinas where demo_owner is not null);
    ${limits("1000", "3")}
    select id into demo from public.boat_plans where marina_id = '${marina}' limit 1;
    insert into public.marinas (name, timezone) values ('Real', 'UTC') returning id into own;
    with b as (insert into public.boats (marina_id, name, length_ft, beam_ft, draft_ft, owner_name) values (own, 'R', 30, 10, 3, 'R') returning id),
      s as (insert into public.storms (marina_id, name, arrives_at) values (own, 'R', now()) returning id)
      insert into public.boat_plans (marina_id, storm_id, boat_id) select own, s.id, b.id from b, s returning id into own_plan;
    ${photo("own_plan", "9 days")}
    ${photo("demo", "2 days")}
    ${photo("demo", "0 days")}
    select count(*) filter (where marina_id = own) || ' real, ' || count(*) filter (where marina_id = '${marina}' and created_at = now()) || ' new, '
      || count(*) filter (where marina_id = '${marina}' and created_at < now()) || ' old' into result from public.boat_photos;`)).toBe("1 real, 1 new, 0 old");
});
