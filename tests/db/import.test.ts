import { afterAll, beforeAll, expect, it } from "vitest";
import { anon, newEmail, removeUser, signInByCode, type Api, type Row } from "./api";

let owner: Api;
let stranger: Api;
let marina: string;
let slips: Row[];
const slip = (code: string) => slips.find((s) => s.code === code)!.id;
const boat = (over: Row = {}) => ({
  name: "Gaviota", length_ft: 36, beam_ft: 12, draft_ft: 5, owner_name: "Ana Ríos", owner_phone: "+507 6000-0000", owner_lang: "es", slip_id: null, ...over,
});
const send = (p_boats: unknown, who = owner) => who.rpc<number>("import_boats", { p_marina: marina, p_boats });
const names = async () => (await owner.get("boats?select=name&order=name")).body.map((b) => b.name);

beforeAll(async () => {
  [owner, stranger] = await Promise.all([signInByCode(newEmail("import")), signInByCode(newEmail("import-other"))]);
  marina = (await owner.rpc<string>("create_marina", {
    p_name: "Bahía Clara", p_timezone: "America/Panama", p_docks: [{ slips: 6, length_ft: 45, beam_ft: 15, depth_ft: 8, exposure: 1 }],
  })).body;
  slips = (await owner.get("slips?select=id,code")).body;
});
afterAll(() => [owner, stranger].forEach((u) => u && removeUser(u)));

it("brings boats with and without a slip", async () => {
  const res = await send([boat({ slip_id: slip("A1") }), boat({ name: " Osprey ", owner_phone: "" })]);
  expect(res.error).toBeUndefined();
  expect(res.body).toBe(2);
  expect((await owner.get("boats?select=name,slip_id,owner_phone&order=name")).body).toEqual([
    { name: "Gaviota", slip_id: slip("A1"), owner_phone: "+507 6000-0000" }, { name: "Osprey", slip_id: null, owner_phone: null }]);
});

it.each([
  ["a taken slip", () => boat({ name: "B", slip_id: slip("A1") }), "SLIP_TAKEN"],
  ["a slip that is too small", () => boat({ name: "B", length_ft: 60, slip_id: slip("A2") }), "DOES_NOT_FIT"],
  ["a slip of another marina", () => boat({ name: "B", slip_id: crypto.randomUUID() }), "NOT_FOUND"],
  ["a boat already there", () => boat({ name: "GAVIOTA" }), "BOAT_EXISTS"],
  ["a disguised name", () => boat({ name: "B\u202E" }), "INVALID_NAME"],
  ["a bad phone", () => boat({ name: "B", owner_phone: "<b>" }), "INVALID_PHONE"],
  ["no size", () => boat({ name: "B", beam_ft: null }), "INVALID_SIZE"],
  ["a size that is not a number", () => boat({ name: "B", beam_ft: "wide" }), "INVALID_FILE"],
  ["an unknown language", () => boat({ name: "B", owner_lang: "xx" }), "INVALID_LANGUAGE"],
])("saves nothing when one row has %s", async (_, bad, code) => {
  expect((await send([boat({ name: "Good" }), bad()])).error).toBe(code);
  expect(await names()).toEqual(["Gaviota", "Osprey"]);
});

it("refuses the same slip twice, something that is not a list, and more than 300 boats", async () => {
  expect((await send([boat({ name: "B", slip_id: slip("A2") }), boat({ name: "C", slip_id: slip("A2") })])).error).toBe("SLIP_TAKEN");
  expect((await send({ name: "B" })).error).toBe("INVALID_FILE");
  expect((await send(Array.from({ length: 299 }, (_, i) => boat({ name: `B${i}` })))).error).toBe("TOO_MANY");
});

it("is only for the marina's own people", async () => {
  expect((await send([boat({ name: "B" })], stranger)).error).toBe("NOT_FOUND");
  expect((await send([boat({ name: "B" })], anon)).status).toBeGreaterThanOrEqual(400);
  expect(await names()).toEqual(["Gaviota", "Osprey"]);
});

it("waits until the storm closes", async () => {
  await owner.rpc("activate_storm", { p_marina: marina, p_name: "Dorada", p_arrives_at: new Date(Date.now() + 48 * 3600e3).toISOString() });
  expect((await send([boat({ name: "B" })])).error).toBe("STORM_ALREADY_ACTIVE");
});
