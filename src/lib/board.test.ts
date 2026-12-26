import { describe, expect, it } from "vitest";
import { boardBoats, callOrder, countStates, freeSlips, plannerInput, timeLeft, whatsappLink, type BoatRow, type MoveRow, type PlanRow, type SlipRow } from "./board";
import { planRelocation, type Exposure } from "./relocation";

const slip = (id: string, exposure: Exposure): SlipRow => ({
  id, code: id, exposure, length_ft: 45, beam_ft: 15, depth_ft: 8, map_x: 0, map_y: 0, map_width: 80, map_height: 70, map_rotation: 0,
});
const boat = (id: string, slip_id: string | null, length_ft = 36): BoatRow => ({
  id, name: id, slip_id, length_ft, beam_ft: 12, draft_ft: 5, owner_name: "Ana", owner_phone: null, owner_lang: "es",
});
const plan = (boat_id: string, over: Partial<PlanRow> = {}): PlanRow => ({
  id: `p-${boat_id}`, boat_id, token: "t", response: null, done: [], signed_name: null, recorded_by: null, departed_at: null, status: "no_response", ...over,
});
const slips = [slip("in1", 1), slip("in2", 1), slip("mid", 2), slip("out1", 3), slip("out2", 3)];

describe("board", () => {
  it("joins each boat with its slip and plan; a departed boat counts as departed", () => {
    const rows = boardBoats(slips, [boat("a", "out1"), boat("b", null)], [
      plan("a", { status: "ready" }), plan("b", { status: "in_progress", departed_at: "2026-12-22T00:00:00Z" }),
    ]);
    expect(rows.map((r) => [r.id, r.slip?.code, r.state])).toEqual([["a", "out1", "ready"], ["b", undefined, "departed"]]);
    expect(countStates(rows)).toEqual({ no_response: 0, in_progress: 0, ready: 1, departed: 1 });
  });

  it("calls silent owners first, then by exposure and size, and skips boats that are done", () => {
    const rows = boardBoats(
      slips,
      [boat("inside", "in1"), boat("started", "out1"), boat("small", "out2", 30), boat("large", "out2", 44), boat("ok", "mid")],
      [plan("inside"), plan("started", { status: "in_progress" }), plan("small"), plan("large"), plan("ok", { status: "ready" })],
    );
    expect(callOrder(rows).map((b) => b.id)).toEqual(["large", "small", "inside", "started"]);
  });

  it("plans around approved moves: that boat stays put and its new slip is taken", () => {
    const rows = boardBoats(slips, [boat("a", "out1"), boat("b", "out2")], [plan("a"), plan("b")]);
    const move: MoveRow = { id: "m", boat_id: "a", from_slip_id: "out1", to_slip_id: "in1", status: "approved" };
    const input = plannerInput(slips, rows, [move]);
    expect(planRelocation(input.slips, input.boats).moves).toEqual([{ boatId: "b", fromSlipId: "out2", toSlipId: "in2" }]);
  });

  it("does not move boats whose owner is leaving, and ignores moves that are no longer active", () => {
    const rows = boardBoats(slips, [boat("a", "out1"), boat("b", "out2")], [plan("a", { response: "leave" }), plan("b")]);
    const old: MoveRow = { id: "m", boat_id: "b", from_slip_id: "out2", to_slip_id: "in1", status: "rejected" };
    const input = plannerInput(slips, rows, [old]);
    expect(planRelocation(input.slips, input.boats).moves).toEqual([{ boatId: "b", fromSlipId: "out2", toSlipId: "in1" }]);
  });

  it.each([
    ["2026-12-24T13:30:00Z", { days: 2, hours: 1 }],
    ["2026-12-22T12:30:00Z", { days: 0, hours: 0 }],
    ["2026-12-22T11:59:00Z", null],
  ])("time left until %s", (at, expected) => {
    expect(timeLeft(at, Date.parse("2026-12-22T12:00:00Z"))).toEqual(expected);
  });
});

describe("freeSlips", () => {
  const slip = (id: string, over = {}) => ({ id, code: id, length_ft: 40, beam_ft: 14, depth_ft: 8, exposure: 1, map_x: 0, map_y: 0, map_width: 0, map_height: 0, ...over }) as SlipRow;
  const size = { length_ft: 40, beam_ft: 14, draft_ft: 8 };
  it("leaves out slips that are taken, awaited by a move, or too small", () => {
    const slips = [slip("ok"), slip("boat"), slip("move"), slip("done"), slip("short", { length_ft: 39 }), slip("narrow", { beam_ft: 13 }), slip("shallow", { depth_ft: 7 })];
    const boats = [{ slip_id: "boat" }] as BoatRow[];
    const moves = [{ to_slip_id: "move", status: "approved" }, { to_slip_id: "done", status: "cancelled" }] as MoveRow[];
    expect(freeSlips(slips, boats, moves, size).map((s) => s.id)).toEqual(["ok", "done"]);
  });
});

it("whatsappLink keeps only digits of the phone and escapes the message", () => {
  expect(whatsappLink("+507 6000-0000", "a & b?")).toBe("https://wa.me/50760000000?text=a%20%26%20b%3F");
});
