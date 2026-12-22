import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anon, auth, newEmail, removeUser, requestCode, signInByCode, signUp, stillSignedIn, type Api, type Row } from "./api";
import { layoutDocks, type Dock } from "../../src/lib/layout";

const dock = (over: Row = {}) => ({ slips: 6, length_ft: 45, beam_ft: 15, depth_ft: 8, exposure: 1, ...over });
const create = (who: Api, over: Row = {}) => who.rpc<string>("create_marina", {
  p_name: "Bahía Clara", p_timezone: "America/Panama", p_docks: [dock({ exposure: 3 }), dock()], ...over,
});
const boat = (over: Row = {}) => ({
  p_name: "Gaviota", p_length_ft: 36, p_beam_ft: 12, p_draft_ft: 5,
  p_owner_name: "Ana Ríos", p_owner_phone: "+507 6000-0000", p_owner_lang: "es", ...over,
});

let owner: Api;
let stranger: Api;
let marina: string;
let slips: Row[];
const slip = (code: string) => slips.find((s) => s.code === code)!.id as string;
const add = (over: Row = {}, who = owner) => who.rpc<string>("add_boat", { p_marina: marina, p_slip: slip("A1"), ...boat(over) });

beforeAll(async () => {
  [owner, stranger] = await Promise.all([signInByCode(newEmail("owner")), signInByCode(newEmail("stranger"))]);
});
afterAll(() => [owner, stranger].forEach((u) => u && removeUser(u)));

describe("signing in with an emailed code", () => {
  it("refuses a wrong code, and stops accepting even the right one after three misses", async () => {
    const email = newEmail("guess");
    const otp = await requestCode(email);
    const wrong = otp === "000000" ? "111111" : "000000";
    for (let i = 0; i < 4; i++) expect((await auth("sign-in/email-otp", { email, otp: wrong })).ok).toBe(false);
    expect((await auth("sign-in/email-otp", { email, otp })).ok).toBe(false);
  });

  it("locks out whoever registered someone else's email with a password first", async () => {
    const email = newEmail("victim");
    const password = "attacker-password-1";
    const registered = await auth("sign-up/email", { email, password, name: "Attacker" });
    expect(registered.ok).toBe(true);
    expect(await stillSignedIn(registered)).toBe(true);
    const victim = await signInByCode(email);
    try {
      expect((await create(victim)).error).toBeUndefined();
      expect((await auth("sign-in/email", { email, password })).ok).toBe(false);
      expect(await stillSignedIn(registered)).toBe(false);
    } finally {
      removeUser(victim);
    }
  });
});

describe("creating a marina", () => {
  it("needs an account with a confirmed email", async () => {
    const unconfirmed = await signUp("unconfirmed");
    try {
      expect((await create(unconfirmed)).error).toBe("EMAIL_NOT_CONFIRMED");
      expect((await create(anon)).status).toBeGreaterThanOrEqual(400);
    } finally {
      removeUser(unconfirmed);
    }
  });

  it.each([
    ["name", { p_name: " " }, "INVALID_NAME"],
    ["time zone", { p_timezone: "Mars/Base" }, "INVALID_TIMEZONE"],
    ["no docks", { p_docks: [] }, "INVALID_DOCKS"],
    ["too many docks", { p_docks: Array(9).fill(dock()) }, "INVALID_DOCKS"],
    ["too many slips", { p_docks: [dock({ slips: 25 })] }, "INVALID_DOCKS"],
    ["impossible size", { p_docks: [dock({ length_ft: 5000 })] }, "INVALID_DOCKS"],
    ["missing size", { p_docks: [{ slips: 4 }] }, "INVALID_DOCKS"],
    ["not a list", { p_docks: { slips: 4 } }, "INVALID_DOCKS"],
  ])("refuses a bad %s", async (_, over, code) => expect((await create(owner, over)).error).toBe(code));

  it("lays out the docks with the most protected nearest to land", async () => {
    const res = await create(owner);
    expect(res.error).toBeUndefined();
    marina = res.body;
    slips = (await owner.get("slips?select=*&order=code")).body;
    expect(slips.length).toBe(12);
    const find = (code: string) => slips.find((s) => s.code === code)!;
    expect(find("A1").exposure).toBe(3); // Docks keep the letters the marina gave them.
    expect(find("B1").map_x as number).toBeLessThan(find("A1").map_x as number);
    const spots = new Set(slips.map((s) => `${s.map_x},${s.map_y}`));
    expect(spots.size).toBe(12);
  });

  it("draws the marina exactly like the preview the person saw", () => {
    const preview = layoutDocks([dock({ exposure: 3 }), dock()] as Dock[]);
    const spot = (s: Row) => [s.code, s.map_x, s.map_y, s.exposure];
    expect(slips.map(spot).sort()).toEqual((preview as Row[]).map(spot).sort());
  });

  it("allows one per account and keeps it from everyone else", async () => {
    expect((await create(owner)).error).toBe("MARINA_EXISTS");
    expect((await stranger.get("marinas")).body).toEqual([]);
    expect((await stranger.get("slips")).body).toEqual([]);
  });
});

describe("boats", () => {
  it("fit their slip and never share it", async () => {
    expect((await add({ p_length_ft: 60 })).error).toBe("DOES_NOT_FIT");
    expect((await add({ p_owner_lang: "zh" })).error).toBeUndefined();
    expect((await add({ p_name: "Otra" })).error).toBe("SLIP_TAKEN");
  });

  it.each([
    [{ p_name: "" }, "INVALID_NAME"], [{ p_owner_name: "a\nb" }, "INVALID_NAME"],
    [{ p_owner_phone: "call me <b>" }, "INVALID_PHONE"], [{ p_length_ft: -1 }, "INVALID_SIZE"],
    [{ p_length_ft: null }, "INVALID_SIZE"], [{ p_owner_lang: "xx" }, "INVALID_LANGUAGE"],
  ])("refuse bad data %j", async (over, code) =>
    expect((await add({ p_slip: slip("A2"), ...over })).error).toBe(code));

  it("cannot be added, removed or berthed by a stranger", async () => {
    const [{ id }] = (await owner.get("boats?select=id")).body;
    expect((await add({ p_slip: slip("A3") }, stranger)).error).toBe("NOT_FOUND");
    expect((await stranger.rpc("remove_boat", { p_boat: id })).error).toBe("NOT_FOUND");
    expect((await stranger.rpc("berth_boat", { p_boat: id, p_slip: slip("A3") })).error).toBe("NOT_FOUND");
    expect((await owner.get("boats?select=id")).body.length).toBe(1);
  });

  it("added during a storm get their own plan, but not in a slip saved for a move", async () => {
    const [{ id }] = (await owner.get("boats?select=id")).body;
    const storm = (await owner.rpc<string>("activate_storm", {
      p_marina: marina, p_name: "Dorada", p_arrives_at: new Date(Date.now() + 48 * 3600e3).toISOString(),
    })).body;
    expect((await owner.rpc("propose_moves", { p_storm: storm, p_moves: [{ boat_id: id, to_slip_id: slip("B1") }] })).error).toBeUndefined();
    expect((await add({ p_slip: slip("B1") })).error).toBe("SLIP_TAKEN");
    const late = (await add({ p_slip: slip("A4"), p_name: "Tardía" })).body;
    expect((await owner.get(`boat_plans?boat_id=eq.${late}&select=status`)).body).toEqual([{ status: "no_response" }]);
    expect((await owner.rpc("remove_boat", { p_boat: late })).error).toBeUndefined();
    const [plan] = (await owner.get(`boat_plans?boat_id=eq.${id}&select=id,token`)).body;
    await anon.rpc("submit_owner_plan", { p_token: plan.token, p_response: "leave", p_done: [], p_signed_name: null });
    await owner.rpc("mark_departed", { p_plan: plan.id });
    expect((await owner.rpc("berth_boat", { p_boat: id, p_slip: slip("A5") })).error).toBe("STORM_ACTIVE");
    await owner.rpc("close_storm", { p_storm: storm });
    expect((await owner.rpc("berth_boat", { p_boat: id, p_slip: slip("A5") })).error).toBeUndefined();
    expect((await owner.get(`boats?id=eq.${id}&select=slip_id`)).body).toEqual([{ slip_id: slip("A5") }]);
  });
});

it("only its owner can delete a marina, and everything goes with it", async () => {
  expect((await stranger.rpc("delete_marina", { p_marina: marina })).error).toBe("NOT_FOUND");
  expect((await owner.rpc("delete_marina", { p_marina: marina })).error).toBeUndefined();
  for (const table of ["marinas", "slips", "boats", "storms"]) expect((await owner.get(table)).body).toEqual([]);
});
