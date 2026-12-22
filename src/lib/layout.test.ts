import { describe, expect, it } from "vitest";
import { layoutDocks, mapSize, MAX_DOCKS, type Dock } from "./layout";

const dock = (over: Partial<Dock> = {}): Dock => ({ slips: 8, length_ft: 45, beam_ft: 15, depth_ft: 8, exposure: 1, ...over });

describe("layoutDocks", () => {
  it("keeps the marina's letters but draws the most protected dock nearest to land", () => {
    const x = (code: string) => layoutDocks([dock({ exposure: 3 }), dock(), dock({ exposure: 2 })]).find((s) => s.code === code)!.map_x;
    expect(x("B1")).toBeLessThan(x("C1"));
    expect(x("C1")).toBeLessThan(x("A1"));
  });

  it.each([1, 2, 5, 24])("never draws two of %i slips in one spot", (slips) => {
    const drawn = layoutDocks([dock({ slips }), dock({ slips })]);
    expect(new Set(drawn.map((s) => `${s.map_x},${s.map_y}`)).size).toBe(slips * 2);
  });
});

it("mapSize grows with the marina and keeps every slip inside", () => {
  expect(mapSize(layoutDocks(Array(3).fill(dock())))).toEqual({ width: 1000, height: 540 });
  const big = layoutDocks(Array(MAX_DOCKS).fill(dock({ slips: 24 })));
  const { width, height } = mapSize(big);
  expect(big.every((s) => s.map_x + s.map_width < width && s.map_y + s.map_height < height)).toBe(true);
});
