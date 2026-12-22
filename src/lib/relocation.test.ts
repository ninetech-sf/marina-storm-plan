import { describe, expect, it } from "vitest";
import { planRelocation, type Boat, type Slip } from "./relocation";

const slip = (id: string, exposure: Slip["exposure"], size: Partial<Slip> = {}): Slip => ({
  id, exposure, lengthFt: 40, beamFt: 14, depthFt: 8, ...size,
});
const boat = (id: string, slipId: string | null, size: Partial<Boat> = {}): Boat => ({
  id, slipId, lengthFt: 36, beamFt: 12, draftFt: 5, leaving: false, ...size,
});
const targets = (slips: Slip[], boats: Boat[]) =>
  Object.fromEntries(planRelocation(slips, boats).moves.map((m) => [m.boatId, m.toSlipId]));

describe("planRelocation", () => {
  it("moves an exposed boat to the most protected free slip", () => {
    const slips = [slip("out", 3), slip("mid", 2), slip("in", 1)];
    expect(planRelocation(slips, [boat("b", "out")])).toEqual({
      moves: [{ boatId: "b", fromSlipId: "out", toSlipId: "in" }],
      unplaced: [],
    });
  });

  it.each([
    ["length", { lengthFt: 35 }],
    ["beam", { beamFt: 11 }],
    ["depth", { depthFt: 4 }],
  ])("never uses a slip that is short on %s", (_, size) => {
    const plan = planRelocation([slip("out", 3), slip("in", 1, size)], [boat("b", "out")]);
    expect(plan).toEqual({ moves: [], unplaced: [{ boatId: "b", reason: "no_fit" }] });
  });

  it("accepts an exact fit", () => {
    const exact = slip("in", 1, { lengthFt: 36, beamFt: 12, depthFt: 5 });
    expect(targets([slip("out", 3), exact], [boat("b", "out")])).toEqual({ b: "in" });
  });

  it("never uses an occupied slip, even if its boat is leaving", () => {
    const slips = [slip("out", 3), slip("in", 1)];
    const boats = [boat("b", "out"), boat("c", "in", { leaving: true })];
    expect(planRelocation(slips, boats)).toEqual({
      moves: [], unplaced: [{ boatId: "b", reason: "none_left" }],
    });
  });

  it("places the most exposed boats first and never shares a slip", () => {
    const slips = [slip("mid", 2), slip("out", 3), slip("in", 1)];
    expect(targets(slips, [boat("m", "mid"), boat("x", "out")])).toEqual({ x: "in" });
  });

  it("places larger boats first within the same exposure", () => {
    const slips = [slip("o1", 3), slip("o2", 3), slip("big", 1), slip("small", 2, { lengthFt: 30 })];
    const boats = [boat("little", "o1", { lengthFt: 28 }), boat("large", "o2")];
    expect(targets(slips, boats)).toEqual({ large: "big", little: "small" });
  });

  it("keeps larger slips free by choosing the tightest fit", () => {
    const slips = [slip("out", 3), slip("huge", 1, { lengthFt: 60, beamFt: 20 }), slip("snug", 1)];
    expect(targets(slips, [boat("b", "out")])).toEqual({ b: "snug" });
  });

  it("leaves alone boats that are leaving, ashore, or already as safe as it gets", () => {
    const slips = [slip("out", 3), slip("in1", 1), slip("in2", 1)];
    const boats = [boat("a", "out", { leaving: true }), boat("b", null), boat("c", "in1")];
    expect(planRelocation(slips, boats)).toEqual({ moves: [], unplaced: [] });
  });
});
