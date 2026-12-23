"use client";

import { useEffect, useState } from "react";
import { dicts, errorText, type Lang } from "@/i18n";
import { backend } from "@/lib/backend";

type Failure = { status?: number; code?: string } | null;

/** The browser reports a closed or failed fingerprint prompt with its own codes; people need one plain message. */
export function passkeyFailure(failure: Failure): Failure {
  if (!failure || failure.status === 0 || failure.code === "over_request_rate_limit") return failure;
  return { code: failure.code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED" ? "PASSKEY_EXISTS" : "PASSKEY_NOT_USED" };
}

/** Shown after signing in with a code: add a passkey for next time, or remove the one on a lost device. */
export function PasskeyOffer({ lang, onDone, failure }: { lang: Lang; onDone: () => Promise<void>; failure: string }) {
  const t = dicts[lang].start;
  const [saved, setSaved] = useState<{ id: string; createdAt?: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void backend().auth.passkey.listUserPasskeys().then(({ data }) => setSaved(data.passkeys));
  }, []);

  async function run(action: () => Promise<Failure>) {
    setBusy(true);
    setError("");
    const refused = await action();
    if (refused) setError(errorText(lang, refused.status === 0 ? "offline" : refused.code));
    setBusy(false);
    return !refused;
  }
  const add = async () => {
    if (await run(async () => passkeyFailure((await backend().auth.passkey.addPasskey()).error))) await onDone();
  };
  const remove = async (id: string) => {
    if (await run(async () => (await backend().auth.passkey.deletePasskey({ id })).error)) setSaved((all) => all.filter((p) => p.id !== id));
  };
  const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString(lang, { dateStyle: "medium" }) : "");

  return (
    <main className="mx-auto max-w-md px-4 py-10 sm:py-16">
      <section className="panel p-5 sm:p-7">
        <h1 className="display text-3xl">{t.passkeyTitle}</h1>
        <p className="mt-3 text-muted">{t.passkeyText}</p>
        {(error || failure) && <p role="alert" className="mt-4 rounded-xl bg-alert-50 p-3 font-semibold text-alert-ink">{error || failure}</p>}
        <button type="button" className="btn btn-main mt-5 w-full" disabled={busy} onClick={add}>{t.passkeyAdd}</button>
        <button type="button" className="btn mt-2 w-full" disabled={busy} onClick={onDone}>{t.passkeyLater}</button>
        {saved.length > 0 && (
          <>
            <h2 className="mt-7 font-bold">{t.passkeyYours}</h2>
            <ul className="mt-1 divide-y divide-line">
              {saved.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                  {t.passkeyAdded(day(p.createdAt))}
                  <button type="button" className="btn" disabled={busy} aria-label={t.passkeyRemoveOne(day(p.createdAt))} onClick={() => remove(p.id)}>{t.passkeyRemove}</button>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </main>
  );
}
