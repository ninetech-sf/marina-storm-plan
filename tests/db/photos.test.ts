import { afterAll, beforeAll, expect, it } from "vitest";
import { anon, removeUser, signUp, type Api, type Row } from "./api";

const jpeg = (bytes: number) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(bytes - 4, 7)]).toString("base64");
type Photo = { id: string; stage: string; image: string };

let staff: Api;
let stranger: Api;
let storm: string;
let plan: Row;
const add = (over: Row = {}, who = staff) => who.rpc<string>("add_boat_photo", { p_plan: plan.id, p_stage: "before", p_image: jpeg(2000), ...over });
const list = (who = staff) => who.rpc<Photo[]>("get_boat_photos", { p_plan: plan.id });

beforeAll(async () => {
  [staff, stranger] = await Promise.all([signUp("photos"), signUp("snoop")]);
  const marina = (await staff.rpc<string>("start_demo")).body;
  storm = (await staff.rpc<string>("activate_storm", { p_marina: marina, p_name: "P", p_arrives_at: new Date(Date.now() + 9e7).toISOString() })).body;
  [plan] = (await staff.get(`boat_plans?storm_id=eq.${storm}&select=id,token&limit=1`)).body;
});
afterAll(() => [staff, stranger].forEach((u) => u && removeUser(u)));

it("keeps before and after photos that the staff and that boat's owner can see", async () => {
  expect((await add()).error).toBeUndefined();
  expect((await add({ p_stage: "after" })).error).toBeUndefined();
  const seen = [{ stage: "before", image: jpeg(2000) }, { stage: "after", image: jpeg(2000) }];
  expect((await list()).body).toMatchObject(seen);
  expect((await anon.rpc("get_owner_photos", { p_token: plan.token })).body).toMatchObject(seen);
});

it("shows and changes nothing for outsiders", async () => {
  const [photo] = (await list()).body;
  expect((await list(stranger)).body).toEqual([]);
  expect((await list(anon)).status).toBeGreaterThanOrEqual(400);
  expect((await anon.rpc("get_owner_photos", { p_token: "x" })).body).toEqual([]);
  expect((await add({}, stranger)).error).toBe("NOT_FOUND");
  expect((await stranger.rpc("remove_boat_photo", { p_photo: photo.id })).error).toBe("NOT_FOUND");
  expect((await staff.get("boat_photos")).status).toBeGreaterThanOrEqual(400); // Only through the functions.
});

it.each([
  ["another file type", { p_image: Buffer.from("<svg onload=alert(1)>").toString("base64") }, "INVALID_PHOTO"],
  ["broken data", { p_image: "%%%" }, "INVALID_PHOTO"],
  ["nothing", { p_image: null }, "INVALID_PHOTO"],
  ["an oversized file", { p_image: jpeg(300_001) }, "INVALID_PHOTO"],
  ["an unknown stage", { p_stage: "during" }, "INVALID_PHOTO"],
])("refuses %s", async (_, over, code) => expect((await add(over)).error).toBe(code));

it("allows two per stage, and staff can take one back", async () => {
  expect((await add()).error).toBeUndefined();
  expect((await add()).error).toBe("TOO_MANY_PHOTOS");
  const [photo] = (await list()).body;
  expect((await staff.rpc("remove_boat_photo", { p_photo: photo.id })).error).toBeUndefined();
  expect((await add()).error).toBeUndefined();
});

it("stops when the storm closes, but the photos stay", async () => {
  await staff.rpc("close_storm", { p_storm: storm });
  expect((await add({ p_stage: "after" })).error).toBe("STORM_CLOSED");
  expect((await anon.rpc<Photo[]>("get_owner_photos", { p_token: plan.token })).body.length).toBe(3);
});
