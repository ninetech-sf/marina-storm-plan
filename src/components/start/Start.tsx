"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { dicts, errorText, type Lang } from "@/i18n";
import { backend, currentUser, errorCode, hasMarina } from "@/lib/backend";
import { BuiltWith } from "../BuiltWith";
import { Header } from "../Header";
import { MarinaForm } from "./MarinaForm";
import { SignIn } from "./SignIn";

export function Start({ lang }: { lang: Lang }) {
  const t = dicts[lang];
  const router = useRouter();
  const [user, setUser] = useState<{ email: string } | null>();
  const [error, setError] = useState("");

  const enter = useCallback(async () => {
    setError("");
    try {
      const found = await currentUser();
      if (found && (await hasMarina())) router.replace(`/${lang}/marina`);
      else setUser(found);
    } catch (e) {
      setError(errorText(lang, errorCode(e)));
    }
  }, [lang, router]);
  useEffect(() => {
    const first = setTimeout(enter);
    return () => clearTimeout(first);
  }, [enter]);

  return (
    <div className="min-h-dvh bg-mist">
      <Header lang={lang} dark>
        {user && (
          <button className="btn border-side-ink/40 bg-transparent hover:bg-primary"
            onClick={async () => { await backend().auth.signOut(); setUser(null); }}>{t.start.signOut}</button>
        )}
      </Header>
      {user ? <MarinaForm lang={lang} email={user.email} onCreated={() => router.replace(`/${lang}/marina`)} />
        : user === null ? <SignIn lang={lang} onDone={enter} failure={error} />
        : <p className="px-4 py-20 text-center text-lg" role="status">{error || t.board.loading}</p>}
      <BuiltWith lang={lang} />
    </div>
  );
}
