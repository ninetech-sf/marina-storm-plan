import { afterAll, beforeAll, expect, it } from "vitest";
import { anon, removeUser, signUp, sql, type Api, type Row } from "./api";

type Past = {
  name: string; activated_at: string; closed_at: string | null; boats: number; answered: number; ready: number; departed: number;
  photos: number; answer_minutes: number | null; moves: Row[];
};
let staff: Api;
let stranger: Api;
let marina: string;
const history = (who = staff) => who.rpc<Past[]>("storm_history", { p_marina: marina });

beforeAll(async () => {
  [staff, stranger] = await Promise.all([signUp("history"), signUp("nosy")]);
  marina = (await staff.rpc<string>("start_demo")).body;
});
afterAll(() => [staff, stranger].forEach((u) => u && removeUser(u)));

it("gives a new demo one finished storm to look at, once", async () => {
  await staff.rpc("start_demo");
  const { body } = await history();
  expect(body.length).toBe(1);
  expect(body[0]).toMatchObject({ boats: 84 });
  expect(body[0].closed_at).not.toBeNull();
  expect(body[0].answered).toBeLessThan(84);
  expect(body[0].departed).toBeGreaterThan(0);
  expect(body[0].moves.length).toBe(6);
});

it("counts what happened in a storm, newest first", async () => {
  const storm = (await staff.rpc<string>("activate_storm", { p_marina: marina, p_name: "Now", p_arrives_at: new Date(Date.now() + 9e7).toISOString() })).body;
  const plans = (await staff.get(`boat_plans?storm_id=eq.${storm}&select=id,token,boats(name,slip_id)`)).body;
  const answer = (p: Row, over: Row) => anon.rpc<{ tasks: string[] }>("submit_owner_plan", { p_token: p.token, p_response: "stay", p_done: [], p_signed_name: null, ...over });
  // Answers arrive 30 minutes after the storm was activated.
  sql(`update public.storms set created_at = now() - interval '30 minutes' where id = '${storm}'`);
  const { tasks } = (await answer(plans[0], {})).body;
  await answer(plans[0], { p_done: tasks, p_signed_name: "Ana" });
  await answer(plans[1], {});
  const [now, before] = (await history()).body;
  expect(now).toMatchObject({ name: "Now", closed_at: null, boats: 84, answered: 2, ready: 1, departed: 0, photos: 0, answer_minutes: 30, moves: [] });
  expect(before.name).not.toBe("Now");
  await staff.rpc("close_storm", { p_storm: storm });
  expect((await history()).body[0].closed_at).not.toBeNull();
});

it("says who approved each move, who did it and when", async () => {
  const storm = (await staff.rpc<string>("activate_storm", { p_marina: marina, p_name: "Moves", p_arrives_at: new Date(Date.now() + 9e7).toISOString() })).body;
  const [boat] = (await staff.get("boats?select=id,name,slips!inner(code)&slips.exposure=eq.3&length_ft=lte.45&beam_ft=lte.15&draft_ft=lte.8&limit=1")).body;
  const [slip] = (await staff.get("slips?code=eq.A3")).body;
  await staff.rpc("propose_moves", { p_storm: storm, p_moves: [{ boat_id: boat.id, to_slip_id: slip.id }] });
  const [move] = (await staff.get("boat_moves?status=eq.proposed")).body;
  await staff.rpc("decide_move", { p_move: move.id, p_approve: true });
  await staff.rpc("complete_move", { p_move: move.id });
  const [{ moves }] = (await history()).body;
  expect(moves).toMatchObject([{ boat: boat.name, from: (boat.slips as Row).code, to: "A3", status: "done", decided_by: "history", done_by: "history" }]);
  expect(moves[0].decided_at && moves[0].done_at).toBeTruthy();
});

it("tells outsiders nothing", async () => {
  expect((await history(stranger)).error).toBe("NOT_FOUND");
  expect((await history(anon)).status).toBeGreaterThanOrEqual(400);
});

it("simulated answers work only on a demo's own storm", async () => {
  const [{ id: storm }] = (await staff.get("storms?status=eq.active")).body;
  expect((await stranger.rpc("simulate_owner_replies", { p_storm: storm })).error).toBe("NOT_FOUND");
  expect((await staff.rpc("simulate_owner_replies", { p_storm: storm })).error).toBeUndefined();
  const states = (await staff.get(`boat_plans?storm_id=eq.${storm}&select=status,response`)).body;
  for (const s of ["ready", "in_progress", "no_response"]) expect(states.filter((p) => p.status === s).length).toBeGreaterThan(5);
  expect(states.some((p) => p.response === "leave")).toBe(true);
});
