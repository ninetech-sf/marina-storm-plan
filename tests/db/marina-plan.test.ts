import { afterAll, beforeAll, expect, it } from "vitest";
import { newEmail, removeUser, signInByCode, signUp, type Api, type Row } from "./api";

const jpeg = (bytes = 2000) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(bytes - 4, 7)]).toString("base64");
const spot = (over: Row = {}) => ({ x: 100, y: 120, w: 60, h: 25, r: 90, ...over });
const dock = (over: Row = {}) => ({ length_ft: 45, beam_ft: 15, depth_ft: 8, exposure: 1, spots: [spot(), spot({ y: 160 })], ...over });
const create = (who: Api, over: Row = {}) => who.rpc<string>("create_marina_from_plan", {
  p_name: "Bahía Clara", p_timezone: "America/Panama", p_docks: [dock(), dock({ exposure: 3 })], p_image: jpeg(), p_height: 700, ...over,
});

let owner: Api;
let stranger: Api;
let marina: string;
beforeAll(async () => {
  [owner, stranger] = await Promise.all([signInByCode(newEmail("plan")), signUp("plan-snoop")]);
});
afterAll(() => [owner, stranger].forEach((u) => u && removeUser(u)));

it.each([
  ["no docks", { p_docks: [] }, "INVALID_DOCKS"],
  ["too many docks", { p_docks: Array(13).fill(dock()) }, "INVALID_DOCKS"],
  ["a dock without slips", { p_docks: [dock({ spots: [] })] }, "INVALID_DOCKS"],
  ["too many slips", { p_docks: [dock({ spots: Array(41).fill(spot()) })] }, "INVALID_DOCKS"],
  ["a slip outside the plan", { p_docks: [dock({ spots: [spot({ x: 5000 })] })] }, "INVALID_DOCKS"],
  ["a slip that is not a number", { p_docks: [dock({ spots: [spot({ r: "NaN" })] })] }, "INVALID_DOCKS"],
  ["a missing position", { p_docks: [dock({ spots: [{ x: 1 }] })] }, "INVALID_DOCKS"],
  ["an impossible size", { p_docks: [dock({ length_ft: 5000 })] }, "INVALID_DOCKS"],
  ["a file that is not a picture", { p_image: Buffer.from("<svg onload=alert(1)>").toString("base64") }, "INVALID_PLAN"],
  ["a picture that is too heavy", { p_image: jpeg(400_001) }, "INVALID_PLAN"],
  ["an impossible height", { p_height: 90000 }, "INVALID_PLAN"],
  ["a bad name", { p_name: " " }, "INVALID_NAME"],
])("refuses %s and creates nothing", async (_, over, code) => {
  expect((await create(owner, over)).error).toBe(code);
  expect((await owner.get("marinas?select=id")).body).toEqual([]);
});

it("needs a confirmed email", async () => expect((await create(stranger)).error).toBe("EMAIL_NOT_CONFIRMED"));

it("keeps every slip where it was drawn, on the plan that was uploaded", async () => {
  const res = await create(owner);
  expect(res.error).toBeUndefined();
  marina = res.body;
  const slips = (await owner.get("slips?select=*&order=code")).body;
  expect(slips.map((s) => s.code)).toEqual(["A1", "A2", "B1", "B2"]);
  expect(slips[1]).toMatchObject({ map_x: 100, map_y: 160, map_width: 60, map_height: 25, map_rotation: 90, exposure: 1 });
  expect((await owner.rpc("get_marina_plan", { p_marina: marina })).body).toEqual({ image: jpeg(), height: 700 });
});

it("shows the plan to nobody else", async () => {
  expect((await stranger.rpc("get_marina_plan", { p_marina: marina })).error).toBe("NOT_FOUND");
  expect((await stranger.get("marina_plans?select=*")).status).toBe(403);
  expect((await owner.get("marina_plans?select=*")).status).toBe(403);
});

it("has no plan for a marina drawn by Holdfast", async () => {
  const demo = (await stranger.rpc<string>("start_demo")).body;
  expect((await stranger.rpc("get_marina_plan", { p_marina: demo })).body).toBeNull();
});
