import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anon, removeUser, signUp, sql, type Api, type Row } from "./api";

let staff: Api;
let stranger: Api;
let marina: string;
let storm: string;
let plan: Row;
const activate = async (name: string) =>
  (await staff.rpc<string>("activate_storm", { p_marina: marina, p_name: name, p_arrives_at: new Date(Date.now() + 9e7).toISOString() })).body;
const planOf = async (s: string) => (await staff.get(`boat_plans?storm_id=eq.${s}&select=*&order=id&limit=1`)).body[0];
const recordedBy = async () => (await planOf(storm)).recorded_by;
const open = (token = plan.token) => anon.rpc<Row>("get_owner_plan", { p_token: token });
const answer = (over: Row = {}, who = anon) =>
  who.rpc<Row>("submit_owner_plan", { p_token: plan.token, p_response: "stay", p_done: [], p_signed_name: null, ...over });

beforeAll(async () => {
  [staff, stranger] = await Promise.all([signUp("links"), signUp("links-stranger")]);
  marina = (await staff.rpc<string>("start_demo")).body;
  storm = await activate("Links");
  plan = await planOf(storm);
});
afterAll(() => [staff, stranger].forEach((u) => u && removeUser(u)));

describe("who recorded an answer", () => {
  it("is nobody else when the owner answers and signs from the link", async () => {
    expect((await answer({ p_signed_name: "Ana Ruiz" })).body.recorded_by_marina).toBe(false);
    expect(await recordedBy()).toBeNull();
  });

  it("names the staff member who signs for the owner, and the owner sees that the marina did it", async () => {
    await answer({ p_signed_name: "Ana Ruiz" }, staff);
    expect(await recordedBy()).toBe("links");
    const seen = (await open()).body;
    expect(seen.recorded_by_marina).toBe(true);
    expect(JSON.stringify(seen)).not.toContain('"links"');
  });

  it("stays while the staff member's signature stands, and goes when the owner signs or decides again", async () => {
    await answer({ p_done: ["fenders"] });
    expect(await recordedBy()).toBe("links");
    await answer({ p_signed_name: "Ana Ruiz" });
    expect(await recordedBy()).toBeNull();
    await answer({ p_done: ["fenders"] }, staff); // Changing what the owner signed counts too.
    expect(await recordedBy()).toBe("links");
    await answer({ p_response: "leave" });
    expect(await recordedBy()).toBeNull();
  });

  it("does not blame the marina for someone signed in elsewhere", async () => {
    await answer({ p_signed_name: "Ana Ruiz" }, stranger);
    expect(await recordedBy()).toBeNull();
  });

  it("treats simulated replies as the owners'", async () => {
    await staff.rpc("simulate_owner_replies", { p_storm: storm });
    expect((await staff.get(`boat_plans?storm_id=eq.${storm}&response=not.is.null&select=id`)).body.length).toBeGreaterThan(20);
    expect((await staff.get(`boat_plans?storm_id=eq.${storm}&recorded_by=not.is.null&select=id`)).body).toEqual([]);
  });
});

describe("replacing a link", () => {
  it("is only for the marina's staff", async () => {
    expect((await stranger.rpc("renew_owner_link", { p_plan: plan.id })).error).toBe("NOT_FOUND");
    expect((await anon.rpc("renew_owner_link", { p_plan: plan.id })).status).toBe(401);
    expect((await open()).status).toBe(200);
  });

  it("stops the old link at once and keeps the answer", async () => {
    const old = plan.token;
    const { body } = await staff.rpc<string>("renew_owner_link", { p_plan: plan.id });
    expect(body).toMatch(/^[0-9a-f]{64}$/);
    expect(body).not.toBe(old);
    expect((await open(old)).error).toBe("NOT_FOUND");
    expect((await answer({ p_token: old })).error).toBe("NOT_FOUND");
    plan = { ...plan, token: body };
    expect((await open()).body.signed_name).toBe("Ana Ruiz");
  });
});

describe("when a link expires", () => {
  const closedDaysAgo = (days: number) => sql(`update public.storms set closed_at = now() - interval '${days} days' where id = '${storm}'`);
  const photos = () => anon.rpc<Row[]>("get_owner_photos", { p_token: plan.token });
  beforeAll(async () => {
    const image = Buffer.from([0xff, 0xd8, 0xff, 0]).toString("base64");
    await staff.rpc("add_boat_photo", { p_plan: plan.id, p_stage: "before", p_image: image });
    await staff.rpc("close_storm", { p_storm: storm });
  });

  it("opens for 30 days after the storm closes", async () => {
    closedDaysAgo(29);
    expect((await open()).status).toBe(200);
    expect((await photos()).body.length).toBe(1);
  });

  it("then shows neither the plan nor the photos, and the marina still has both", async () => {
    closedDaysAgo(31);
    expect((await open()).error).toBe("LINK_EXPIRED");
    expect((await photos()).body).toEqual([]);
    expect((await planOf(storm)).signed_name).toBe("Ana Ruiz");
    expect((await staff.rpc<Row[]>("get_boat_photos", { p_plan: plan.id })).body.length).toBe(1);
  });
});
