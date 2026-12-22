import { createClient } from "@aws-amplifygen3/backend-client-js";

let client: ReturnType<typeof createClient> | undefined;

/** Browser only: it holds the visitor's session. */
export function backend() {
  client ??= createClient(process.env.AMPLIFY_BACKEND_URL!, process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY!);
  return client;
}

/** Runs a database function and throws its error code, such as SLIP_TAKEN. */
export async function call<T = null>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error, status } = await backend().rpc(fn, args);
  if (error) throw new Error(status === 0 ? "offline" : error.message);
  return data as T;
}
export const errorCode = (e: unknown) => (e instanceof Error ? e.message : undefined);

const isDemo = (email: string) => /^demo-.+@example\.com$/.test(email);

/** The signed-in person, or null for visitors and demo accounts. */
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

/** A throwaway account per visitor, so each one gets a private demo marina. Nobody ever needs its password. */
export async function enterDemo(fresh = false) {
  const { auth } = backend();
  const { data } = await auth.getSession();
  // The demo never mixes with someone's real marina.
  const keep = !fresh && isDemo(data.session?.user?.email ?? "");
  if (!keep) {
    if (data.session) await auth.signOut();
    const { error } = await auth.signUp.email({
      email: `demo-${crypto.randomUUID()}@example.com`,
      password: crypto.randomUUID() + crypto.randomUUID(),
      name: "Demo",
    });
    if (error) throw new Error(error.status === 0 ? "offline" : error.code);
  }
  await call("start_demo");
}
