"use client";

import { useEffect, useState, type FormEvent } from "react";
import { dicts, errorText, type Lang } from "@/i18n";
import { backend } from "@/lib/backend";
import { PasskeyOffer, passkeyFailure } from "./PasskeyOffer";

type Failure = { status?: number; code?: string } | null;

export function SignIn({ lang, onDone, failure }: { lang: Lang; onDone: () => Promise<void>; failure: string }) {
  const t = dicts[lang].start;
  const [providers, setProviders] = useState<{ id: string; name: string }[]>([]);
  const [passkeys, setPasskeys] = useState(false);
  const [offer, setOffer] = useState(false);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Passkeys, Google and any other single sign-on appear only where this backend has them configured.
  useEffect(() => {
    void backend().auth.getMethods().then(({ data }) => {
      if (!data) return;
      setProviders([...data.social, ...data.oauth]);
      setPasskeys("PublicKeyCredential" in window && !!data.passkeyRelyingParty?.origins.includes(location.origin));
    });
  }, []);

  async function run(action: () => Promise<Failure>) {
    setBusy(true);
    setError("");
    const refused = await action();
    if (refused) setError(errorText(lang, refused.status === 0 ? "offline" : refused.code));
    setBusy(false);
    return !refused;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const { auth } = backend();
    if (!sent) {
      if (await run(async () => (await auth.emailOtp.sendVerificationOtp({ email })).error)) setSent(true);
    } else if (await run(async () => (await auth.signIn.emailOtp({ email, otp: code.trim() })).error)) {
      if (passkeys) setOffer(true);
      else await onDone();
    }
  }

  async function enterWithPasskey() {
    if (await run(async () => passkeyFailure((await backend().auth.signIn.passkey()).error))) await onDone();
  }

  const social = (provider: string) => run(async () => {
    const { data, error: refused } = await backend().auth.signIn.social({ provider, callbackURL: `${location.origin}/${lang}/start` });
    if (data?.url) location.assign(data.url);
    return refused;
  });

  if (offer) return <PasskeyOffer lang={lang} onDone={onDone} failure={failure} />;
  return (
    <main className="mx-auto max-w-md px-4 py-10 sm:py-16">
      <form className="panel p-5 sm:p-7" onSubmit={submit}>
        <h1 className="display text-3xl">{t.signInTitle}</h1>
        <p className="mt-3 text-muted">{t.signInText}</p>
        {!sent && (passkeys || providers.length > 0) && (
          <div className="mt-6 space-y-2">
            {passkeys && <button type="button" className="btn w-full" disabled={busy} onClick={enterWithPasskey}>{t.passkeyUse}</button>}
            {providers.map((p) => (
              <button key={p.id} type="button" className="btn w-full" disabled={busy} onClick={() => social(p.id)}>{t.withProvider(p.name)}</button>
            ))}
            <p className="flex items-center gap-3 pt-2 text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">{t.or}</p>
          </div>
        )}
        {sent ? (
          <>
            <p className="mt-6" role="status">{t.codeSent(email)}</p>
            <label className="mt-4 block font-semibold" htmlFor="code">{t.code}</label>
            <input id="code" key="code" autoFocus required inputMode="numeric" autoComplete="one-time-code" pattern="\s*[0-9]{6}\s*" maxLength={10}
              value={code} onChange={(e) => setCode(e.target.value)} className="field mt-1 w-full text-xl font-bold tracking-[0.3em]" />
            <p className="mt-3 text-sm text-muted">{t.codeMissing}</p>
          </>
        ) : (
          <>
            <label className="mt-6 block font-semibold" htmlFor="email">{t.email}</label>
            <input id="email" key="email" type="email" required maxLength={200} autoComplete="email" value={email}
              onChange={(e) => setEmail(e.target.value)} className="field mt-1 w-full text-base" />
          </>
        )}
        {(error || failure) && <p role="alert" className="mt-4 rounded-xl bg-alert-50 p-3 font-semibold text-alert-ink">{error || failure}</p>}
        <button className="btn btn-main mt-5 w-full" disabled={busy}>{sent ? t.signIn : t.sendCode}</button>
        {sent && (
          <button type="button" className="btn mt-2 w-full" onClick={() => { setSent(false); setCode(""); setError(""); }}>{t.otherEmail}</button>
        )}
      </form>
    </main>
  );
}
