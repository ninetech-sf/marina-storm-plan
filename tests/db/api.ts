import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const { local } = JSON.parse(readFileSync("amplify.local.json", "utf8"));
const apikey = "hpk_v1.local";
const origin = `http://localhost:${local.frontend_port}`;

export type Row = Record<string, unknown>;
export type Reply<T = Row[]> = { status: number; body: T; error?: string };

export class Api {
  constructor(private jwt?: string, readonly email?: string) {}

  private async call<T>(method: string, path: string, body?: unknown): Promise<Reply<T>> {
    const res = await fetch(`${local.endpoint}/rest/${path}`, {
      method,
      headers: {
        apikey,
        "content-type": "application/json",
        prefer: "return=representation",
        ...(this.jwt && { authorization: `Bearer ${this.jwt}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    const json = text ? JSON.parse(text) : null;
    return { status: res.status, body: json, error: res.ok ? undefined : (json?.message ?? text) };
  }

  get = (path: string) => this.call<Row[]>("GET", path);
  patch = (path: string, body: Row) => this.call<Row[]>("PATCH", path, body);
  post = (path: string, body: Row) => this.call<Row[]>("POST", path, body);
  del = (path: string) => this.call<Row[]>("DELETE", path);
  rpc = <T = unknown>(fn: string, args: Row = {}) => this.call<T>("POST", `rpc/${fn}`, args);
}

export const anon = new Api();

export async function signUp(name: string): Promise<Api> {
  const email = `test-${name}-${crypto.randomUUID().slice(0, 8)}@example.com`;
  const headers = { apikey, origin, "content-type": "application/json" };
  const res = await fetch(`${local.endpoint}/auth/sign-up/email`, {
    method: "POST",
    headers,
    body: JSON.stringify({ email, password: crypto.randomUUID(), name }),
  });
  if (!res.ok) throw new Error(`sign-up ${res.status}: ${await res.text()}`);
  const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const token = await fetch(`${local.endpoint}/auth/token`, { headers: { ...headers, cookie } });
  if (!token.ok) throw new Error(`token ${token.status}: ${await token.text()}`);
  return new Api((await token.json()).token, email);
}

/** Deletes only the user this test created; its demo marina goes with it. */
export function removeUser(user: Api) {
  execFileSync("aws", ["amplifygen3", "local", "backend", "user", "delete", "--email", user.email!, "--yes"], {
    stdio: "ignore",
  });
}

/** Runs as the database admin, to set up cases the app itself does not allow. */
export function sql(query: string) {
  execFileSync("aws", ["amplifygen3", "local", "db", "query", query], { stdio: "ignore" });
}
