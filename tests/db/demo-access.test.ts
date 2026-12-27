import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Api, demoOwner, newEmail, rehearse, removeUser, signInByCode, visitor } from "./api";

const guest = visitor();
let member: Api;
let marina: string;
beforeAll(async () => {
  marina = (await guest.rpc<string>("start_demo")).body;
  member = await signInByCode(newEmail("member"));
});
afterAll(() => [guest, member].forEach((u) => u && removeUser(u)));

describe("a demo needs no account", () => {
  it("opens for the browser that holds its key, and only there", async () => {
    expect((await guest.get("marinas?select=id")).body).toEqual([{ id: marina }]);
    expect((await visitor().get("marinas?select=id")).body).toEqual([]);
  });

  it("can do everything its screen offers without a storm: add, import and berth boats", async () => {
    const slips = (await guest.get("slips?select=id,code,boats(id)&exposure=eq.1")).body.filter((x) => !(x.boats as unknown[]).length);
    const boat = { p_marina: marina, p_name: "Nueva", p_length_ft: 20, p_beam_ft: 8, p_draft_ft: 2, p_owner_name: "Ana", p_owner_phone: null, p_owner_lang: "es" };
    const added = await guest.rpc<string>("add_boat", { ...boat, p_slip: slips[0].id });
    expect(added.error).toBeUndefined();
    expect((await guest.rpc("berth_boat", { p_boat: added.body, p_slip: slips[1].id })).error).toBeUndefined();
    expect((await guest.rpc("remove_boat", { p_boat: added.body })).error).toBeUndefined();
    expect((await guest.rpc("import_boats", { p_marina: marina, p_boats: [] })).error).toBeUndefined();
    expect((await visitor().rpc("add_boat", { ...boat, p_slip: slips[0].id })).error).toBe("NOT_FOUND");
  });

  it("does not open with what the database keeps, which is only the key's hash", async () => {
    const [{ demo_owner }] = (await guest.get("marinas?select=demo_owner")).body;
    expect(demo_owner).toBe(demoOwner(guest));
    expect((await new Api(undefined, undefined, demo_owner as string).get("marinas")).body).toEqual([]);
  });

  it.each(["", "short", "g".repeat(64), "A".repeat(64), "a".repeat(65)])("refuses a weak key %j", async (key) => {
    expect((await new Api(undefined, undefined, key).rpc("start_demo")).error).toBe("NOT_FOUND");
  });

  it("never mixes with an account: someone signed in cannot use a demo key", async () => {
    const both = new Api(member["jwt"], undefined, guest.demoKey);
    expect((await both.get("marinas")).body).toEqual([]);
    expect((await both.rpc("set_crew_link", { p_marina: marina, p_on: true })).error).toBe("NOT_FOUND");
  });
});

describe("demos per network", () => {
  /** Opens 20 demos from one address, then one more from `next`, and undoes it all. */
  const oneMore = (next: string, age = "0 minutes") => rehearse("", `
    perform set_config('request.headers', '{"cloudfront-viewer-address": "198.51.100.7:4000"}', true);
    insert into public.marinas (name, timezone, demo_owner) select 'N', 'UTC', 'net-' || n from generate_series(1, 20) n;
    update public.marinas set created_at = now() - interval '${age}' where demo_owner like 'net-%';
    perform set_config('request.headers', '{"cloudfront-viewer-address": "${next}"}', true);
    begin
      insert into public.marinas (name, timezone, demo_owner) values ('N', 'UTC', 'one-more');
      result := 'opened, ' || (select count(*) from public.marinas where demo_owner like 'net-%' and demo_network is not null) || ' addresses kept';
    exception when raise_exception then result := sqlerrm;
    end;`);

  it.each([
    ["stop at 20 in an hour", "198.51.100.7:5000", "0 minutes", "DEMO_FULL"],
    ["leave everyone else alone", "203.0.113.9:4000", "0 minutes", "opened, 20 addresses kept"],
    ["start again after an hour, and the address is forgotten", "198.51.100.7:5000", "61 minutes", "opened, 0 addresses kept"],
  ])("%s", (_, next, age, result) => expect(oneMore(next, age)).toBe(result));

  it("counts a whole IPv6 network as one", () => {
    const network = (address: string) => rehearse("", `
      perform set_config('request.headers', '{"cloudfront-viewer-address": "${address}"}', true); result := private.visitor_network();`);
    expect(network("2001:db8:1:2:aaaa:bbbb:cccc:dddd:4000")).toBe("2001:db8:1:2::/64");
    expect(network("2001:db8:1:2:1:2:3:4:5000")).toBe("2001:db8:1:2::/64");
  });
});
