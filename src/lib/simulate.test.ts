import { expect, it } from "vitest";
import type { BoardBoat } from "./board";
import { demoReplies } from "./simulate";

const boat = (i: number, state: BoardBoat["state"] = "no_response") =>
  ({ id: `b${i}`, owner_name: `Owner ${i}`, state, plan: { token: `t${i}` } }) as BoardBoat;

it("answers for most owners, leaves some silent and includes one who leaves", () => {
  const replies = demoReplies(Array.from({ length: 16 }, (_, i) => boat(i)));
  expect(replies.length).toBeGreaterThan(10);
  expect(replies.length).toBeLessThan(16);
  expect(replies.some((r) => r.response === "leave")).toBe(true);
  expect(replies[0]).toMatchObject({ token: "t0", name: "Owner 0" });
});

it("never overwrites an owner who already answered", () => {
  expect(demoReplies([boat(0, "ready"), boat(1, "in_progress"), boat(2, "departed")])).toEqual([]);
});
