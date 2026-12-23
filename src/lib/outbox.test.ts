import { expect, it, vi } from "vitest";
import { createOutbox } from "./outbox";

type Plan = { done: string[] };
/** A server that can be out of reach, and a phone that keeps its storage between visits. */
function world() {
  const server = { up: true, done: [] as string[], received: [] as string[], refuse: "" };
  const kept = new Map<string, string>();
  const reach = () => { if (!server.up) throw new Error("offline"); };
  const open = (initial: Plan = { done: [] }) => createOutbox<Plan, string>({
    key: "k", initial,
    storage: () => ({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v) }),
    load: async () => { reach(); return { done: [...server.done] }; },
    send: async (op) => {
      reach();
      if (op === server.refuse) throw new Error("NOT_APPROVED");
      server.received.push(op);
      if (!server.done.includes(op)) server.done.push(op);
      return { done: [...server.done] };
    },
  });
  return { server, open, kept };
}
const plus = (op: string) => (ops: string[]) => [...ops, op];

it("keeps changes without signal and sends them in order when it returns", async () => {
  const { server, open } = world();
  const box = open();
  await box.start();
  server.up = false;
  await box.add(plus("a"));
  await box.add(plus("b"));
  expect(box.get()).toMatchObject({ ops: ["a", "b"], status: "waiting", offline: true });
  server.up = true;
  await box.sync();
  expect(server.received).toEqual(["a", "b"]);
  expect(box.get()).toMatchObject({ plan: { done: ["a", "b"] }, ops: [], status: "saved", offline: false });
});

it("survives closing the page: the next visit sends what was waiting", async () => {
  const { server, open } = world();
  const first = open();
  await first.start();
  server.up = false;
  await first.add(plus("a"));
  const second = open();
  await second.start();
  expect(second.get()).toMatchObject({ ops: ["a"], status: "waiting" });
  server.up = true;
  await second.sync();
  expect(server.received).toEqual(["a"]);
});

it("without signal shows the last plan this phone saw, not the older page it opened", async () => {
  const { server, open } = world();
  server.done = ["x"];
  await open().start();
  server.up = false;
  const box = open({ done: [] });
  await box.start();
  expect(box.get().plan).toEqual({ done: ["x"] });
});

it("drops a refused change, says which one, and still sends the rest", async () => {
  const { server, open } = world();
  const box = open();
  await box.start();
  server.up = false;
  await box.add(plus("bad"));
  await box.add(plus("good"));
  server.up = true;
  server.refuse = "bad";
  await box.sync();
  expect(server.received).toEqual(["good"]);
  expect(box.get()).toMatchObject({ ops: [], refused: { code: "NOT_APPROVED", op: "bad" } });
});

it("sends a change made while another one is on its way", async () => {
  const { server, open } = world();
  const box = open();
  await box.start();
  const sending = box.add(plus("a"));
  void box.add(plus("b"));
  await sending;
  expect(server.received).toEqual(["a", "b"]);
});

it("stops waiting for a server that never answers", async () => {
  vi.useFakeTimers();
  const box = createOutbox<Plan, string>({
    key: "k", initial: { done: [] }, storage: () => ({ getItem: () => null, setItem: () => {} }),
    load: async () => ({ done: [] }), send: () => new Promise(() => {}),
  });
  await box.start();
  const sending = box.add(plus("a"));
  await vi.advanceTimersByTimeAsync(20_000);
  await sending;
  expect(box.get()).toMatchObject({ ops: ["a"], status: "waiting" });
  vi.useRealTimers();
});

it("admits it when the browser keeps nothing", async () => {
  const box = createOutbox<Plan, string>({
    key: "k", initial: { done: [] }, storage: () => { throw new Error("blocked"); },
    load: async () => { throw new Error("offline"); }, send: async () => { throw new Error("offline"); },
  });
  await box.add(plus("a"));
  expect(box.get()).toMatchObject({ stored: false, status: "waiting" });
});
