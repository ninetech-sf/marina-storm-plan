import { createHash, generateKeyPairSync, randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { auth, authGet, newEmail, origin, removeUser, requestCode, type Row } from "./api";

type Passkey = { id: string };
const users: { email: string }[] = [];
const list = async (session: Response) => (await (await authGet("passkey/list-user-passkeys", session)).json()) as Passkey[];

async function byCode(email: string) {
  const res = await auth("sign-in/email-otp", { email, otp: await requestCode(email) });
  users.push({ email });
  return res;
}

const bytes = (b: Buffer) => Buffer.concat([Buffer.from([0x59, b.length >> 8, b.length & 255]), b]);
const text = (s: string) => Buffer.concat([Buffer.from([0x60 + s.length]), Buffer.from(s)]);

/** Answers the browser's part of a registration, as a phone with a fingerprint reader would. */
async function addPasskey(session: Response) {
  const asked = await authGet("passkey/generate-register-options", session);
  if (!asked.ok) return asked;
  const options = await asked.json();
  const { x, y } = generateKeyPairSync("ec", { namedCurve: "P-256" }).publicKey.export({ format: "jwk" });
  const id = randomBytes(16);
  const coordinate = (label: number, v: string) => Buffer.concat([Buffer.from([label, 0x58, 32]), Buffer.from(v, "base64url")]);
  const authData = Buffer.concat([
    createHash("sha256").update(options.rp.id).digest(), Buffer.from([0x45, 0, 0, 0, 0]), Buffer.alloc(16), Buffer.from([0, 16]), id,
    Buffer.from([0xa5, 1, 2, 3, 0x26, 0x20, 1]), coordinate(0x21, x!), coordinate(0x22, y!),
  ]);
  const clientData = JSON.stringify({ type: "webauthn.create", challenge: options.challenge, origin, crossOrigin: false });
  const attestation = Buffer.concat([
    Buffer.from([0xa3]), text("fmt"), text("none"), text("attStmt"), Buffer.from([0xa0]), text("authData"), bytes(authData),
  ]);
  const credential = {
    id: id.toString("base64url"), rawId: id.toString("base64url"), type: "public-key", clientExtensionResults: {},
    response: { clientDataJSON: Buffer.from(clientData).toString("base64url"), attestationObject: attestation.toString("base64url"), transports: ["internal"] },
  };
  return auth("passkey/verify-registration", { response: credential }, [session, asked]);
}

describe("passkeys", () => {
  let owner: Response;
  let stranger: Response;
  beforeAll(async () => {
    [owner, stranger] = await Promise.all([byCode(newEmail("passkey")), byCode(newEmail("thief"))]);
  });
  afterAll(() => users.forEach(removeUser));

  it("adds one only for someone signed in", async () => {
    expect((await authGet("passkey/generate-register-options")).status).toBe(401);
    expect((await addPasskey(owner)).status).toBe(200);
    expect(await list(owner)).toHaveLength(1);
  });

  it("lets nobody else see or remove it", async () => {
    const [{ id }] = await list(owner);
    expect(await list(stranger)).toEqual([]);
    expect((await auth("passkey/delete-passkey", { id }, [stranger])).ok).toBe(false);
    expect(await list(owner)).toHaveLength(1);
  });

  it("drops the one left by whoever registered someone else's email first", async () => {
    const email = newEmail("victim");
    const squatter = await auth("sign-up/email", { email, password: "attacker-password-1", name: "Attacker" });
    expect((await addPasskey(squatter)).status).toBe(200);
    expect(await list(await byCode(email))).toEqual([]);
  });

  it("removes a lost device", async () => {
    const [{ id }] = await list(owner);
    expect((await auth("passkey/delete-passkey", { id } satisfies Row, [owner])).ok).toBe(true);
    expect(await list(owner)).toEqual([]);
  });
});
