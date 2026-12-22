import { describe, expect, it } from "vitest";
import { planRelocation, type Boat, type Exposure, type Move, type Slip } from "./relocation";

/** Small repeatable random numbers, so a failure can be replayed. */
function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function marina(seed: number): { slips: Slip[]; boats: Boat[] } {
  const next = random(seed);
  const pick = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  const slips = Array.from({ length: 9 }, (_, i) => ({
    id: `s${i}`, lengthFt: pick(28, 50), beamFt: pick(10, 16), depthFt: pick(4, 9), exposure: pick(1, 3) as Exposure,
  }));
  const boats = slips.slice(0, 5).map((s, i) => ({
    id: `b${i}`, slipId: s.id, leaving: next() < 0.1,
    lengthFt: pick(20, s.lengthFt), beamFt: pick(8, s.beamFt), draftFt: pick(2, s.depthFt),
  }));
  return { slips, boats };
}

/** What makes one plan better than another, most important first. */
function score(slips: Slip[], boats: Boat[], moves: Move[]): [number, number, number] {
  const slip = new Map(slips.map((s) => [s.id, s]));
  const boat = new Map(boats.map((b) => [b.id, b]));
  let [rescued, safer, spare] = [0, 0, 0];
  for (const m of moves) {
    const [from, to, b] = [slip.get(m.fromSlipId)!, slip.get(m.toSlipId)!, boat.get(m.boatId)!];
    rescued += Number(from.exposure === 3);
    safer += from.exposure - to.exposure;
    spare += to.lengthFt - b.lengthFt + to.beamFt - b.beamFt;
  }
  return [rescued, safer, -spare];
}
const better = (a: number[], b: number[]) => {
  const i = a.findIndex((v, n) => v !== b[n]);
  return i >= 0 && a[i] > b[i];
};

function bestByTryingEverything(slips: Slip[], boats: Boat[]) {
  const taken = new Set(boats.map((b) => b.slipId));
  let best = score(slips, boats, []);
  const visit = (i: number, used: Set<string>, moves: Move[]) => {
    if (i === boats.length) {
      const s = score(slips, boats, moves);
      if (better(s, best)) best = s;
      return;
    }
    visit(i + 1, used, moves);
    const b = boats[i];
    const from = slips.find((s) => s.id === b.slipId)!;
    if (b.leaving) return;
    for (const s of slips) {
      if (taken.has(s.id) || used.has(s.id) || s.exposure >= from.exposure) continue;
      if (b.lengthFt > s.lengthFt || b.beamFt > s.beamFt || b.draftFt > s.depthFt) continue;
      visit(i + 1, new Set(used).add(s.id), [...moves, { boatId: b.id, fromSlipId: from.id, toSlipId: s.id }]);
    }
  };
  visit(0, new Set(), []);
  return best;
}

describe("the best plan for the whole marina", () => {
  it("does not let one boat take the only slip another could use", () => {
    const slip = (id: string, lengthFt: number, exposure: Exposure): Slip => ({ id, lengthFt, exposure, beamFt: 15, depthFt: 8 });
    const boat = (id: string, lengthFt: number, draftFt: number, slipId: string): Boat => ({ id, lengthFt, draftFt, slipId, beamFt: 12, leaving: false });
    const slips = [slip("deep", 40, 1), { ...slip("shallow", 42, 1), depthFt: 4 }, slip("x1", 50, 3), slip("x2", 50, 3)];
    // The longer boat prefers "deep", the tighter fit, but it is the only one the keelboat can use.
    const { moves, unplaced } = planRelocation(slips, [boat("motor", 40, 3, "x1"), boat("keel", 35, 7, "x2")]);
    expect(unplaced).toEqual([]);
    expect(moves.map((m) => [m.boatId, m.toSlipId]).sort()).toEqual([["keel", "deep"], ["motor", "shallow"]]);
  });

  it("matches an exhaustive search on 300 random marinas", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const { slips, boats } = marina(seed);
      const { moves } = planRelocation(slips, boats);
      expect(score(slips, boats, moves), `seed ${seed}`).toEqual(bestByTryingEverything(slips, boats));
    }
  });

  it("plans 300 boats in under a second", () => {
    const slips = Array.from({ length: 600 }, (_, i): Slip => ({
      id: `s${i}`, lengthFt: 30 + (i * 7) % 40, beamFt: 12 + (i % 8), depthFt: 5 + (i % 6), exposure: ((i % 3) + 1) as Exposure,
    }));
    const boats = slips.filter((s) => s.exposure > 1).slice(0, 300).map((s, i): Boat => ({
      id: `b${i}`, slipId: s.id, leaving: false, lengthFt: s.lengthFt - 3, beamFt: s.beamFt - 1, draftFt: s.depthFt - 1,
    }));
    const start = performance.now();
    planRelocation(slips, boats);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});
