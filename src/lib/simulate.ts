import type { BoardBoat } from "./board";

export type Reply = { token: string; response: "stay" | "leave"; done: "all" | "some"; signed: boolean };

/** Demo only. A fixed mix of answers, so the board always tells the same story. */
const MIX: (Omit<Reply, "token"> | null)[] = [
  { response: "stay", done: "all", signed: true },
  { response: "stay", done: "some", signed: true },
  null,
  { response: "stay", done: "all", signed: true },
  { response: "leave", done: "all", signed: true },
  { response: "stay", done: "all", signed: true },
  { response: "stay", done: "some", signed: false },
];

export function demoReplies(boats: BoardBoat[]): (Reply & { name: string })[] {
  return boats
    .filter((b) => b.plan && b.state === "no_response")
    .flatMap((b, i) => {
      const mix = MIX[i % MIX.length];
      return mix ? [{ ...mix, token: b.plan!.token, name: b.owner_name }] : [];
    });
}
