import { expect, it } from "vitest";
import { workTime } from "./worktime";

const HOUR = 3_600_000;
const now = Date.parse("2026-09-01T12:00:00Z");
const base = { moves: 5, crews: 2, minutesPerMove: 45, arrivesAt: new Date(now + 48 * HOUR).toISOString(), now };

it("shares the moves between crews and ends 12 hours before the storm", () => {
  // Two crews and five moves: one crew does three.
  expect(workTime(base)).toEqual({ minutes: 135, startBy: now + 36 * HOUR - 135 * 60_000, late: false });
});

it("counts more crews than moves as one round", () => {
  expect(workTime({ ...base, moves: 2, crews: 6 }).minutes).toBe(45);
});

it.each([[14.25, false], [14.24, true]])("with %f hours left, late is %s", (hours, late) => {
  expect(workTime({ ...base, arrivesAt: new Date(now + hours * HOUR).toISOString() }).late).toBe(late);
});
