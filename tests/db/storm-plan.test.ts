import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anon, removeUser, signUp, sql, type Api, type Row } from "./api";

const TABLES = ["marinas", "marina_members", "slips", "boats", "storms", "boat_plans", "boat_moves"];
const num = (v: unknown) => Number(v);

let staff: Api;
let other: Api;
let marina: string;
let storm: string;
let slips: Row[];
let boats: Row[];

const boatIn = (exposure: number, skip = 0) => {
  const ids = slips.filter((s) => s.exposure === exposure).map((s) => s.id);
  return boats.filter((b) => ids.includes(b.slip_id)).sort((a, b) => num(a.length_ft) - num(b.length_ft))[skip];
};
const fits = (b: Row, s: Row) =>
  num(b.length_ft) <= num(s.length_ft) && num(b.beam_ft) <= num(s.beam_ft) && num(b.draft_ft) <= num(s.depth_ft);
const free = () => slips.filter((s) => !boats.some((b) => b.slip_id === s.id));
const freeFor = (b: Row) => free().find((s) => s.exposure === 1 && fits(b, s))!;
const planOf = async (b: Row) => (await staff.get(`boat_plans?boat_id=eq.${b.id}&storm_id=eq.${storm}`)).body[0];
const propose = (moves: Row[]) => staff.rpc("propose_moves", { p_storm: storm, p_moves: moves });
const activeMoves = async () => (await staff.get(`boat_moves?storm_id=eq.${storm}&status=eq.proposed`)).body;
const reload = async () => {
  slips = (await staff.get(`slips?marina_id=eq.${marina}&order=code`)).body;
  boats = (await staff.get(`boats?marina_id=eq.${marina}&order=name`)).body;
};

beforeAll(async () => {
  [staff, other] = await Promise.all([signUp("staff"), signUp("other")]);
  const [mine, theirs] = await Promise.all([staff.rpc<string>("start_demo"), other.rpc<string>("start_demo")]);
  expect([mine.error, theirs.error]).toEqual([undefined, undefined]);
  marina = mine.body;
  await reload();
  const activated = await staff.rpc<string>("activate_storm", {
    p_marina: marina, p_name: "Test Storm", p_arrives_at: new Date(Date.now() + 48 * 3600e3).toISOString(),
  });
  expect(activated.error).toBeUndefined();
  storm = activated.body;
});
afterAll(() => [staff, other].filter(Boolean).forEach(removeUser));

describe("who sees what", () => {
  it.each(TABLES)("%s: members only see their own marina, signed-out visitors nothing", async (table) => {
    const mine = await staff.get(`${table}?select=*`);
    expect(mine.status).toBe(200);
    const key = table === "marinas" ? "id" : "marina_id";
    if (table !== "boat_moves") expect(mine.body.length).toBeGreaterThan(0);
    expect(mine.body.every((r) => r[key] === marina)).toBe(true);
    expect((await other.get(`${table}?${key}=eq.${marina}`)).body).toEqual([]);
    expect((await anon.get(`${table}?select=*`)).status).toBe(401);
  });

  it.each(TABLES)("%s: nobody writes directly, only through the functions", async (table) => {
    const key = table === "marinas" ? "id" : "marina_id";
    expect((await staff.patch(`${table}?${key}=eq.${marina}`, { [key]: marina })).status).toBe(403);
    expect((await staff.del(`${table}?${key}=eq.${marina}`)).status).toBe(403);
    expect((await staff.post(table, { [key]: marina })).status).toBe(403);
  });

  it("another marina's staff cannot act on this one", async () => {
    const boat = boatIn(3);
    const calls = await Promise.all([
      other.rpc("activate_storm", { p_marina: marina, p_name: "X", p_arrives_at: new Date().toISOString() }),
      other.rpc("close_storm", { p_storm: storm }),
      other.rpc("propose_moves", { p_storm: storm, p_moves: [{ boat_id: boat.id, to_slip_id: freeFor(boat).id }] }),
      other.rpc("mark_departed", { p_plan: (await planOf(boat)).id }),
    ]);
    expect(calls.map((c) => c.error)).toEqual(Array(4).fill("NOT_FOUND"));
  });

  it("signed-out visitors cannot call staff functions", async () => {
    expect((await anon.rpc("start_demo")).status).toBe(401);
    expect((await anon.rpc("close_storm", { p_storm: storm })).status).toBe(401);
  });
});

describe("demo marina", () => {
  it("returns the same marina when started again", async () => {
    expect((await staff.rpc("start_demo")).body).toBe(marina);
  });
  it("starts with every boat in a slip it fits, and room to relocate", () => {
    expect(boats.length).toBeGreaterThan(12);
    for (const b of boats) expect(fits(b, slips.find((s) => s.id === b.slip_id)!)).toBe(true);
    expect(free().filter((s) => s.exposure === 1).length).toBeGreaterThan(2);
  });
});

describe("storm", () => {
  it("creates one plan with its own link per boat, and only one storm is active", async () => {
    const plans = (await staff.get(`boat_plans?storm_id=eq.${storm}`)).body;
    expect(plans.length).toBe(boats.length);
    expect(new Set(plans.map((p) => p.token)).size).toBe(boats.length);
    expect(String(plans[0].token)).toMatch(/^[0-9a-f]{64}$/);
    const again = await staff.rpc("activate_storm", {
      p_marina: marina, p_name: "Second", p_arrives_at: new Date().toISOString(),
    });
    expect(again.error).toBe("STORM_ALREADY_ACTIVE");
  });
});

describe("owner link", () => {
  const answer = (token: unknown, response: string, done: string[], name: string | null = null) =>
    anon.rpc<Row>("submit_owner_plan", { p_token: token, p_response: response, p_done: done, p_signed_name: name });

  it("shows only that boat and never the owner's contact details", async () => {
    const boat = boatIn(2);
    const reply = await anon.rpc<Row>("get_owner_plan", { p_token: (await planOf(boat)).token });
    expect(reply.body).toMatchObject({ boat_name: boat.name, storm_name: "Test Storm", status: "no_response" });
    expect(JSON.stringify(reply.body)).not.toContain(String(boat.owner_phone));
    expect(JSON.stringify(reply.body)).not.toContain(String(boat.owner_email));
  });

  it("reveals nothing for a wrong link", async () => {
    expect((await anon.rpc("get_owner_plan", { p_token: "0".repeat(64) })).error).toBe("NOT_FOUND");
    expect((await answer("0".repeat(64), "stay", [])).error).toBe("NOT_FOUND");
  });

  it("is ready only when every task is done and the plan is signed", async () => {
    const { token } = await planOf(boatIn(2));
    const started = await answer(token, "stay", []);
    const tasks = started.body.tasks as string[];
    expect(started.body.status).toBe("in_progress");
    expect((await answer(token, "stay", tasks)).body.status).toBe("in_progress");
    expect((await answer(token, "stay", tasks.slice(1), "Ana Ruiz")).body.status).toBe("in_progress");
    expect((await answer(token, "stay", tasks)).body).toMatchObject({ status: "ready", signed_name: "Ana Ruiz" });
  });

  it("asks for a new signature when the decision changes", async () => {
    const { token } = await planOf(boatIn(2));
    expect((await answer(token, "leave", [])).body).toMatchObject({ status: "in_progress", signed_name: null });
  });

  it.each([
    ["an unknown decision", "maybe", [], "INVALID_RESPONSE"],
    ["an unknown task", "stay", ["free_beer"], "INVALID_TASK"],
  ])("rejects %s", async (_, response, done, error) => {
    expect((await answer((await planOf(boatIn(2))).token, response, done)).error).toBe(error);
  });
});

describe("moves", () => {
  it.each([["length_ft", "length_ft"], ["beam_ft", "beam_ft"], ["draft_ft", "depth_ft"]])(
    "rejects a slip that is too small on %s alone",
    async (boatSide, slipSide) => {
      const boat = boatIn(3);
      const to = freeFor(boat);
      const resize = (ft: unknown) => sql(`update public.boats set ${boatSide} = ${num(ft)} where id = '${boat.id}'`);
      try {
        resize(num(to[slipSide]) + 0.5);
        expect((await propose([{ boat_id: boat.id, to_slip_id: to.id }])).error).toBe("DOES_NOT_FIT");
      } finally {
        resize(boat[boatSide]);
      }
    },
  );

  it("rejects a slip that is taken, not safer, or repeated", async () => {
    const boat = boatIn(3);
    const same = free().find((s) => s.exposure === 3 && fits(boat, s))!;
    const second = boats.find((b) => b.id !== boat.id && fits(b, freeFor(boat)) && boatIn(3, 1).id === b.id)!;
    const cases: [Row[], string][] = [
      [[{ boat_id: boat.id, to_slip_id: slips.find((s) => s.exposure === 1 && !free().includes(s) && fits(boat, s))!.id }], "SLIP_TAKEN"],
      [[{ boat_id: boat.id, to_slip_id: same.id }], "NOT_SAFER"],
      [[boat, second].map((b) => ({ boat_id: b.id, to_slip_id: freeFor(boat).id })), "SLIP_TAKEN"],
    ];
    for (const [moves, error] of cases) expect((await propose(moves)).error).toBe(error);
    expect(await activeMoves()).toEqual([]);
  });

  it("does nothing to the boat until staff approve and complete it", async () => {
    const boat = boatIn(3);
    const to = freeFor(boat);
    expect((await propose([{ boat_id: boat.id, to_slip_id: to.id }])).error).toBeUndefined();
    const [move] = await activeMoves();
    expect((await other.rpc("decide_move", { p_move: move.id, p_approve: true })).error).toBe("NOT_FOUND");
    expect((await staff.rpc("complete_move", { p_move: move.id })).error).toBe("NOT_APPROVED");
    expect((await staff.rpc("decide_move", { p_move: move.id, p_approve: true })).error).toBeUndefined();
    await reload();
    expect(boats.find((b) => b.id === boat.id)!.slip_id).toBe(boat.slip_id);
    expect((await staff.rpc("complete_move", { p_move: move.id })).error).toBeUndefined();
    await reload();
    expect(boats.find((b) => b.id === boat.id)!.slip_id).toBe(to.id);
  });

  it("replaces old proposals but keeps approved moves", async () => {
    const [a, b] = [boatIn(3), boatIn(3, 1)];
    const slipA = freeFor(a);
    await propose([{ boat_id: a.id, to_slip_id: slipA.id }]);
    const [move] = await activeMoves();
    await staff.rpc("decide_move", { p_move: move.id, p_approve: true });
    const slipB = free().find((s) => s.id !== slipA.id && num(s.exposure) < 3 && fits(b, s))!;
    await propose([{ boat_id: b.id, to_slip_id: slipB.id }]);
    await propose([{ boat_id: b.id, to_slip_id: slipB.id }]);
    expect((await activeMoves()).map((m) => m.boat_id)).toEqual([b.id]);
    expect((await staff.get(`boat_moves?id=eq.${move.id}`)).body[0].status).toBe("approved");
  });

  it("cancels the move when the owner decides to leave, and frees the slip once departed", async () => {
    const [move] = (await staff.get(`boat_moves?storm_id=eq.${storm}&status=eq.approved`)).body;
    const boat = boats.find((b) => b.id === move.boat_id)!;
    const plan = await planOf(boat);
    expect((await staff.rpc("mark_departed", { p_plan: plan.id })).error).toBe("NOT_LEAVING");
    await anon.rpc("submit_owner_plan", { p_token: plan.token, p_response: "leave", p_done: [], p_signed_name: null });
    expect((await staff.get(`boat_moves?id=eq.${move.id}`)).body[0].status).toBe("cancelled");
    expect((await propose([{ boat_id: boat.id, to_slip_id: move.to_slip_id }])).error).toBe("BOAT_LEAVING");
    expect((await staff.rpc("mark_departed", { p_plan: plan.id })).error).toBeUndefined();
    await reload();
    expect(boats.find((b) => b.id === boat.id)!.slip_id).toBeNull();
    const back = await anon.rpc("submit_owner_plan", { p_token: plan.token, p_response: "stay", p_done: [], p_signed_name: null });
    expect(back.error).toBe("ALREADY_DEPARTED");
  });
});

describe("closed storm", () => {
  it("stops every change", async () => {
    const plan = await planOf(boatIn(2));
    const [move] = await activeMoves();
    expect((await staff.rpc("close_storm", { p_storm: storm })).error).toBeUndefined();
    const replies = await Promise.all([
      anon.rpc("submit_owner_plan", { p_token: plan.token, p_response: "stay", p_done: [], p_signed_name: null }),
      staff.rpc("decide_move", { p_move: move.id, p_approve: true }),
      propose([]),
      staff.rpc("mark_departed", { p_plan: plan.id }),
      staff.rpc("close_storm", { p_storm: storm }),
    ]);
    expect(replies.map((r) => r.error)).toEqual(Array(5).fill("STORM_CLOSED"));
  });
});
