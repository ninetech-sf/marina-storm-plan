import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

const { local } = JSON.parse(readFileSync("amplify.local.json", "utf8"));
const apikey = "hpk_v1.local";
export const origin = `http://localhost:${local.frontend_port}`;

export type Row = Record<string, unknown>;
export type Reply<T = Row[]> = { status: number; body: T; error?: string };

export class Api {
  constructor(private jwt?: string, readonly email?: string, readonly demoKey?: string) {}

  private async call<T>(method: string, path: string, body?: unknown): Promise<Reply<T>> {
    const res = await fetch(`${local.endpoint}/rest/${path}`, {
      method,
      headers: {
        apikey,
        "content-type": "application/json",
        prefer: "return=representation",
        ...(this.jwt && { authorization: `Bearer ${this.jwt}` }),
        ...(this.demoKey && { "x-demo-key": this.demoKey }),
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

const headers = { apikey, origin, "content-type": "application/json" };
export const newEmail = (name: string) => `test-${name}-${crypto.randomUUID().slice(0, 8)}@example.com`;
const cookies = (from: Response[]) => ({ cookie: from.flatMap((r) => r.headers.getSetCookie()).map((c) => c.split(";")[0]).join("; ") });
export const auth = (path: string, body: Row, as: Response[] = []) =>
  fetch(`${local.endpoint}/auth/${path}`, { method: "POST", headers: { ...headers, ...cookies(as) }, body: JSON.stringify(body) });
export const authGet = (path: string, ...as: Response[]) =>
  fetch(`${local.endpoint}/auth/${path}`, { headers: { ...headers, ...cookies(as) } });

/** Someone trying the demo: no account, only a key their browser made up. */
export const visitor = () => new Api(undefined, undefined, randomBytes(32).toString("hex"));
export const demoOwner = (who: Api) => createHash("sha256").update(who.demoKey!).digest("hex");

/** Signs in with the code the backend emails; the local mail catcher keeps it. */
export async function signInByCode(email: string, name?: string): Promise<Api> {
  const signedIn = await auth("sign-in/email-otp", { email, otp: await requestCode(email) });
  if (name) await auth("update-user", { name }, [signedIn]);
  return session(email, signedIn);
}

export async function requestCode(email: string): Promise<string> {
  const sent = await auth("email-otp/send-verification-otp", { email, type: "sign-in" });
  if (!sent.ok) throw new Error(`send code ${sent.status}: ${await sent.text()}`);
  const mail = `http://localhost:${local.mail_port}/api/v1`;
  for (let i = 0; i < 40; i++) {
    const { messages } = await (await fetch(`${mail}/search?query=${encodeURIComponent(`to:"${email}"`)}`)).json();
    if (messages.length) {
      const { Text } = await (await fetch(`${mail}/message/${messages[0].ID}`)).json();
      return Text.match(/\b\d{6}\b/)[0];
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("no email arrived");
}

const askToken = (res: Response) => authGet("token", res);

async function session(email: string, res: Response): Promise<Api> {
  if (!res.ok) throw new Error(`sign-in ${res.status}: ${await res.text()}`);
  const token = await askToken(res);
  if (!token.ok) throw new Error(`token ${token.status}: ${await token.text()}`);
  return new Api((await token.json()).token, email);
}

/** Deletes only what this test created: the visitor's demo, or the account. */
export function removeUser(user: { readonly email?: string; readonly demoKey?: string }) {
  if (user.demoKey) return sql(`delete from public.marinas where demo_owner = '${demoOwner(user as Api)}'`);
  execFileSync("aws", ["amplifygen3", "local", "backend", "user", "delete", "--email", user.email!, "--yes"], {
    stdio: "ignore",
  });
}

/** Runs as the database admin, to set up cases the app itself does not allow. */
export function sql(query: string) {
  execFileSync("aws", ["amplifygen3", "local", "db", "query", query], { stdio: "ignore" });
}

/** Runs a block as the database admin, gives back what it puts in `result`, and undoes all of it. */
export function rehearse(declare: string, block: string): string {
  const query = `do $$ declare result text; ${declare} begin ${block} raise exception 'RESULT<%>', result; end $$;`;
  try {
    execFileSync("aws", ["amplifygen3", "local", "db", "query", query], { encoding: "utf8", stdio: "pipe" });
  } catch (e) {
    const { stdout, stderr } = e as { stdout: string; stderr: string };
    const found = (stdout + stderr).match(/RESULT<([^>]*)>/);
    if (found) return found[1];
    throw new Error(stdout + stderr);
  }
  throw new Error("the block did not end");
}
