import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anon, removeUser, signUp, sql, type Api } from "./api";

const HOUR = 3600e3;
const inHours = (h: number) => new Date(Date.now() + h * HOUR).toISOString();

let user: Api;
let marina: string;
let storm: string;
let token: string;
const activate = (args: Record<string, unknown> = {}) =>
  user.rpc<string>("activate_storm", { p_marina: marina, p_name: "Storm", p_arrives_at: inHours(24), ...args });
const submit = (args: Record<string, unknown>) =>
  anon.rpc<{ done: string[]; signed_name: string }>("submit_owner_plan", {
    p_token: token, p_response: "stay", p_done: [], p_signed_name: null, ...args,
  });

beforeAll(async () => {
  user = await signUp("security");
  marina = (await user.rpc<string>("start_demo")).body;
  storm = (await activate()).body;
  token = (await user.get(`boat_plans?storm_id=eq.${storm}&select=token&limit=1`)).body[0].token as string;
});
afterAll(() => removeUser(user));

describe("what an owner link can store", () => {
  it("refuses repeated tasks, so a link cannot fill the database", async () => {
    expect((await submit({ p_done: Array(1000).fill("fenders") })).error).toBe("INVALID_TASK");
    expect((await submit({ p_done: ["fenders", "fenders"] })).error).toBe("INVALID_TASK");
  });

  it.each([["line break", "Ana\nReady"], ["text direction override", "Ana \u202Eyaduseut"], ["zero width", "An\u200Ba"]])(
    "refuses a signature with a %s",
    async (_, name) => expect((await submit({ p_signed_name: name })).error).toBe("INVALID_NAME"),
  );

  it("accepts real names", async () => {
    for (const name of ["José Ñáñez-O'Neill", "李小龙"]) expect((await submit({ p_signed_name: name })).body.signed_name).toBe(name);
  });
});

describe("storm limits", () => {
  it("needs a real name and an arrival within ten days", async () => {
    await user.rpc("close_storm", { p_storm: storm });
    for (const p_arrives_at of ["infinity", "1900-01-01", inHours(24 * 11), null]) {
      expect((await activate({ p_arrives_at })).error).toBe("INVALID_DATE");
    }
    for (const p_name of [null, "  ", "x".repeat(81), "a\nb"]) expect((await activate({ p_name })).error).toBe("INVALID_NAME");
  });

  it("keeps only the latest storms of a marina", async () => {
    for (let i = 0; i < 12; i++) await user.rpc("close_storm", { p_storm: (await activate({ p_name: `S${i}` })).body });
    const kept = (await user.get("storms?select=name&order=created_at.desc")).body;
    expect(kept.length).toBe(10);
    expect(kept[0].name).toBe("S11");
  });

  it("refuses an oversized list of moves", async () => {
    const p_storm = (await activate()).body;
    const p_moves = Array(501).fill({ boat_id: crypto.randomUUID(), to_slip_id: crypto.randomUUID() });
    expect((await user.rpc("propose_moves", { p_storm, p_moves })).error).toBe("TOO_MANY");
  });
});

it("a new demo clears out demos older than two weeks and leaves recent ones", async () => {
  const [old, visitor] = await Promise.all([signUp("old-demo"), signUp("new-demo")]);
  try {
    const stale = (await old.rpc<string>("start_demo")).body;
    sql(`update public.marinas set created_at = now() - interval '15 days' where id = '${stale}'`);
    await visitor.rpc("start_demo");
    expect((await old.get("marinas")).body).toEqual([]);
    expect((await user.get("marinas")).body.length).toBe(1);
  } finally {
    [old, visitor].forEach(removeUser);
  }
});
