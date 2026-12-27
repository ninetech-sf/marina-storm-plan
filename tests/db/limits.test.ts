import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { newEmail, removeUser, signInByCode, type Api, type Row } from "./api";

let staff: Api;
let marina: string;
let storm: string;
beforeAll(async () => {
  staff = await signInByCode(newEmail("limits"), "n".repeat(5000));
  marina = (await staff.rpc<string>("start_demo")).body;
  storm = (await staff.rpc<string>("activate_storm", { p_marina: marina, p_name: "Limits", p_arrives_at: new Date(Date.now() + 9e7).toISOString() })).body;
});
afterAll(() => staff && removeUser(staff));

describe("reads that multiply", () => {
  it.each([
    "marinas?select=id,boats(id,marinas(id))",
    "storms?select=id,boat_plans(id,storms(id,boat_plans(id)))",
    "marinas?select=a:boats(id),b:boats(id),c:boats(id)",
  ])("are refused: %s", async (path) => {
    expect((await staff.get(path)).error).toBe("TOO_MANY_TABLES");
  });

  it("still allows a table with one related table", async () => {
    const { body } = await staff.get("marinas?select=id,boats(id)");
    expect((body[0].boats as Row[]).length).toBe(84);
  });
});

it("cuts a very long account name wherever it is kept or shown", async () => {
  const [boat] = (await staff.get("boats?select=id,length_ft,beam_ft,draft_ft,slips!inner(code)&slips.exposure=eq.3&order=length_ft&limit=1")).body as Record<string, number>[];
  const taken = new Set((await staff.get("boats?select=slip_id")).body.map((b) => b.slip_id));
  const free = (await staff.get(`slips?select=id&exposure=eq.1&length_ft=gte.${boat.length_ft}&beam_ft=gte.${boat.beam_ft}&depth_ft=gte.${boat.draft_ft}`)).body.find((s) => !taken.has(s.id))!;
  await staff.rpc("propose_moves", { p_storm: storm, p_moves: [{ boat_id: boat.id, to_slip_id: free.id }] });
  const [move] = (await staff.get(`boat_moves?storm_id=eq.${storm}&select=id`)).body;
  await staff.rpc("decide_move", { p_move: move.id, p_approve: true });
  await staff.rpc("complete_move", { p_move: move.id });
  const [past] = (await staff.rpc<{ moves: Row[] }[]>("storm_history", { p_marina: marina })).body;
  expect(past.moves[0]).toMatchObject({ status: "done", decided_by: "n".repeat(120), done_by: "n".repeat(120) });
});
