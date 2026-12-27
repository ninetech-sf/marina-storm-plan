import { createClient } from "@aws-amplifygen3/backend-client-js";

let client: ReturnType<typeof createClient> | undefined;

const DEMO_KEY = "holdfast.demo";
export const inDemo = () => localStorage.getItem(DEMO_KEY) !== null;

/** Data requests carry the demo's key, which the database ignores for anyone signed in. */
const send: typeof fetch = (input, init) => {
  const key = localStorage.getItem(DEMO_KEY);
  if (!key || !String(input instanceof Request ? input.url : input).includes("/rest/")) return fetch(input, init);
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  headers.set("x-demo-key", key);
  return fetch(input, { ...init, headers });
};

/** Browser only: it holds the visitor's session. */
export function backend() {
  client ??= createClient(process.env.AMPLIFY_BACKEND_URL!, process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY!, { global: { fetch: send } });
  return client;
}

/** Runs a database function and throws its error code, such as SLIP_TAKEN. */
export async function call<T = null>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error, status } = await backend().rpc(fn, args);
  if (error) throw new Error(status === 0 ? "offline" : error.message);
  return data as T;
}
export const errorCode = (e: unknown) => (e instanceof Error ? e.message : undefined);

// Demos opened before they stopped needing an account.
const isDemo = (email: string) => /^demo-.+@example\.com$/.test(email);

/** The signed-in person, or null for visitors and old demo accounts. */
export async function currentUser() {
  const { data } = await backend().auth.getSession();
  const user = data.session?.user;
  return user?.email && !isDemo(user.email) ? { email: user.email } : null;
}

export async function hasMarina() {
  const { data, error } = await backend().from("marinas").select("id").not("owner_id", "is", null);
  if (error) throw new Error("offline");
  return data.length > 0;
}

/** Gives each visitor a private demo marina, opened by a key that stays in this browser. */
export async function enterDemo(fresh = false) {
  const { auth } = backend();
  // The demo never mixes with someone's real marina.
  if ((await auth.getSession()).data.session) await auth.signOut();
  if (fresh || !inDemo()) {
    const key = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(DEMO_KEY, key);
  }
  await call("start_demo");
}
