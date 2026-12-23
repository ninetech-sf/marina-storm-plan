import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anon, removeUser, signUp, sql, type Api, type Row } from "./api";

type Move = { id: string; boat: string; from: string; to: string; status: string; done_at: string | null };
type Crew = { marina_name: string; storm_name: string | null; moves: Move[] };

let staff: Api;
let other: Api;
let marina: string;
let storm: string;
let token: string;
let moves: Row[];

const link = (on = true, as = staff) => as.rpc<string | null>("set_crew_link", { p_marina: marina, p_on: on });
const plan = (t = token) => anon.rpc<Crew>("get_crew_plan", { p_token: t });
const finish = (move: unknown, at = new Date().toISOString(), t = token, by: string | undefined = "Luis Ortega") =>
  anon.rpc<Crew>("complete_crew_move", { p_token: t, p_move: move, p_done_at: at, p_by: by });
const moveRow = async (id: unknown) => (await staff.get(`boat_moves?id=eq.${id}`)).body[0];

beforeAll(async () => {
  [staff, other] = await Promise.all([signUp("staff"), signUp("other")]);
  marina = (await staff.rpc<string>("start_demo")).body;
  storm = (await staff.rpc<string>("activate_storm", {
    p_marina: marina, p_name: "Crew Storm", p_arrives_at: new Date(Date.now() + 48 * 3600e3).toISOString(),
  })).body;
  const slips = (await staff.get(`slips?marina_id=eq.${marina}`)).body;
  const boats = (await staff.get(`boats?marina_id=eq.${marina}`)).body;
  const taken = new Set(boats.map((b) => b.slip_id));
  const fits = (b: Row, s: Row) => (["length_ft", "beam_ft"] as const).every((k) => Number(b[k]) <= Number(s[k])) && Number(b.draft_ft) <= Number(s.depth_ft);
  const chosen: Row[] = [];
  for (const b of boats.filter((x) => slips.find((s) => s.id === x.slip_id)?.exposure === 3)) {
    const to = slips.find((s) => s.exposure === 1 && !taken.has(s.id) && fits(b, s));
    if (!to || chosen.length === 5) continue;
    taken.add(to.id);
    chosen.push({ boat_id: b.id, to_slip_id: to.id });
  }
  expect((await staff.rpc("propose_moves", { p_storm: storm, p_moves: chosen })).error).toBeUndefined();
  moves = (await staff.get(`boat_moves?storm_id=eq.${storm}`)).body;
  // The last one stays proposed.
  for (const m of moves.slice(0, 4)) await staff.rpc("decide_move", { p_move: m.id, p_approve: true });
  token = (await link()).body!;
});
afterAll(() => [staff, other].filter(Boolean).forEach(removeUser));

describe("the crew link", () => {
  it("only the marina's own staff can create it", async () => {
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect((await link(true, other)).error).toBe("NOT_FOUND");
    expect((await link(true, anon)).status).toBe(401);
  });

  it("shows approved moves only, and no contact details", async () => {
    const { body } = await plan();
    expect(body.moves.map((m) => m.id).sort()).toEqual(moves.slice(0, 4).map((m) => m.id).sort());
    expect(JSON.stringify(body)).not.toMatch(/owner|phone|email|@example/);
  });

  it("opens nothing without the right token", async () => {
    expect((await plan("0".repeat(64))).error).toBe("NOT_FOUND");
    expect((await finish(moves[0].id, undefined, "0".repeat(64))).error).toBe("NOT_FOUND");
  });
});

describe("marking a move as done", () => {
  it("puts the boat in its new slip and keeps the time it happened", async () => {
    await new Promise((r) => setTimeout(r, 1100));
    const at = new Date(Date.now() - 500).toISOString();
    const { body, error } = await finish(moves[0].id, at);
    expect(error).toBeUndefined();
    expect(body.moves.find((m) => m.id === moves[0].id)?.status).toBe("done");
    expect(Date.parse(String((await moveRow(moves[0].id)).done_at))).toBe(Date.parse(at));
    expect((await staff.get(`boats?id=eq.${moves[0].boat_id}`)).body[0].slip_id).toBe(moves[0].to_slip_id);
  });

  it("tells the marina who moved it, in the board and in the history, but not the rest of the crew", async () => {
    expect((await moveRow(moves[0].id)).done_by).toBe("Luis Ortega");
    const [past] = (await staff.rpc<{ moves: Row[] }[]>("storm_history", { p_marina: marina })).body;
    expect(past.moves.find((m) => m.id === moves[0].id)?.done_by).toBe("Luis Ortega");
    expect(JSON.stringify((await plan()).body)).not.toContain("Luis Ortega");
  });

  it.each([["empty", "  "], ["disguised", "Luis\u202Eagetro"], ["too long", "x".repeat(61)]])("refuses a name that is %s", async (_, name) => {
    expect((await finish(moves[1].id, undefined, token, name)).error).toBe("INVALID_NAME");
    expect((await moveRow(moves[1].id)).status).toBe("approved");
  });

  it("can be sent twice without changing anything, not even who did it", async () => {
    const before = await moveRow(moves[0].id);
    expect((await finish(moves[0].id, undefined, token, "Dana Cole")).error).toBeUndefined();
    expect(await moveRow(moves[0].id)).toEqual(before);
  });

  it.each([
    ["in the future", 24 * 3600e3],
    ["before it was approved", -24 * 3600e3],
  ])("never records a time %s", async (_, shift) => {
    const id = moves[shift > 0 ? 1 : 2].id;
    expect((await finish(id, new Date(Date.now() + shift).toISOString())).error).toBeUndefined();
    const m = await moveRow(id);
    expect(Date.parse(String(m.done_at))).toBeGreaterThanOrEqual(Date.parse(String(m.decided_at)));
    expect(Date.parse(String(m.done_at))).toBeLessThanOrEqual(Date.now() + 1000);
  });

  it("still takes a move saved by a phone that never asked for a name", async () => {
    const { error } = await anon.rpc("complete_crew_move", { p_token: token, p_move: moves[0].id, p_done_at: new Date().toISOString() });
    expect(error).toBeUndefined();
  });

  it("refuses a move nobody approved, and one from another storm", async () => {
    expect((await finish(moves[4].id)).error).toBe("NOT_APPROVED");
    const theirs = (await other.rpc<string>("start_demo")).body;
    const [foreign] = (await other.get(`boat_moves?marina_id=eq.${theirs}&limit=1`)).body;
    expect((await finish(foreign.id)).error).toBe("NOT_FOUND");
  });

  it("refuses a boat whose owner has decided to leave", async () => {
    sql(`update public.boat_plans set response = 'leave', done = '{}' where storm_id = '${storm}' and boat_id = '${moves[3].boat_id}'`);
    expect((await finish(moves[3].id)).error).toBe("BOAT_LEAVING");
  });
});

describe("turning the link off", () => {
  it("a new link replaces the old one, and off means off", async () => {
    const old = token;
    token = (await link()).body!;
    expect(token).not.toBe(old);
    expect((await plan(old)).error).toBe("NOT_FOUND");
    expect((await plan()).error).toBeUndefined();
    expect((await link(false)).body).toBeNull();
    expect((await plan()).error).toBe("NOT_FOUND");
  });

  it("outlives the storm: a closed one accepts no changes and the next one appears", async () => {
    token = (await link()).body!;
    await staff.rpc("close_storm", { p_storm: storm });
    expect((await plan()).body).toMatchObject({ storm_name: null, moves: [] });
    expect((await finish(moves[3].id)).error).toBe("STORM_CLOSED");
    await staff.rpc("activate_storm", { p_marina: marina, p_name: "Next Storm", p_arrives_at: new Date(Date.now() + 48 * 3600e3).toISOString() });
    expect((await plan()).body).toMatchObject({ storm_name: "Next Storm", moves: [] });
  });
});
