import { expect, it } from "vitest";
import { sameScale, slipsAlong, type Line } from "./planDocks";
import type { Dock } from "./layout";

const dock: Dock = { slips: 4, length_ft: 40, beam_ft: 20, depth_ft: 8, exposure: 2 };
const down: Line = { x1: 500, y1: 100, x2: 500, y2: 300, sides: "both" };
const middle = (s: { map_x: number; map_y: number; map_width: number; map_height: number }) => [s.map_x + s.map_width / 2, s.map_y + s.map_height / 2];

it("puts slips on both sides of the drawn line, in true proportion", () => {
  const slips = slipsAlong(down, dock, 0);
  expect(slips.map((s) => s.code)).toEqual(["A1", "A2", "A3", "A4"]);
  // Two per side share 200 units: each is 100 wide and, being 40 × 20 ft, 200 long.
  expect(slips[0]).toMatchObject({ map_width: 200, map_height: 100, exposure: 2, length_ft: 40 });
  expect(slips.map(middle).map((p) => p.map(Math.round))).toEqual([[396, 150], [396, 250], [604, 150], [604, 250]]);
  // Bows point away from the dock.
  expect(slips.map((s) => Math.round(s.map_rotation) + 0)).toEqual([180, 180, 0, 0]);
});

it.each([["right", 446], ["left", 554]] as const)("can use only the %s side", (sides, x) => {
  const slips = slipsAlong({ ...down, sides }, dock, 2);
  expect(slips.map((s) => s.code)).toEqual(["C1", "C2", "C3", "C4"]);
  expect(slips.every((s) => s.map_height === 50)).toBe(true);
  expect(slips.every((s) => Math.abs(middle(s)[0] - x) < 1)).toBe(true);
});

it("turns with the line", () => {
  const [first] = slipsAlong({ x1: 100, y1: 100, x2: 200, y2: 200, sides: "right" }, dock, 0);
  expect(Math.round(((first.map_rotation % 360) + 360) % 360)).toBe(135);
});

it("survives a line without length", () => {
  const slips = slipsAlong({ x1: 5, y1: 5, x2: 5, y2: 5, sides: "both" }, dock, 0);
  expect(slips.every((s) => s.map_width > 0 && Number.isFinite(s.map_rotation))).toBe(true);
});

it("guesses the slips of the next dock from the scale of the last one", () => {
  // The last dock fits 4 slips in 200 units on both sides, so 330 units fit 6.6, rounded to whole pairs.
  expect(sameScale({ ...down, y2: 430 }, { ...dock, line: down })).toBe(6);
  expect(sameScale({ ...down, y2: 101 }, { ...dock, line: down })).toBe(2);
  expect(sameScale({ ...down, y2: 9000 }, { ...dock, line: down })).toBe(40);
});
