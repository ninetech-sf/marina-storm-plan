"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { dicts, type Lang } from "@/i18n";

type InstallEvent = Event & { prompt: () => Promise<unknown> };
const never = () => () => {};

/** Chrome lets the page offer the install itself; Safari only does it from its own menu. */
export function InstallHint({ lang }: { lang: Lang }) {
  const t = dicts[lang].crew;
  const [ask, setAsk] = useState<InstallEvent>();
  const installed = useSyncExternalStore(never, () => matchMedia("(display-mode: standalone)").matches, () => true);
  const ios = useSyncExternalStore(never, () => /iPhone|iPad/.test(navigator.userAgent), () => false);
  useEffect(() => {
    const keep = (e: Event) => { e.preventDefault(); setAsk(e as InstallEvent); };
    addEventListener("beforeinstallprompt", keep);
    return () => removeEventListener("beforeinstallprompt", keep);
  }, []);
  if (installed) return null;
  return (
    <section className="mt-10 rounded-2xl bg-water-50 p-5">
      <h2 className="text-xl font-bold">{t.installTitle}</h2>
      <p className="mt-1">{t.installText}</p>
      {ask ? <button className="btn btn-main mt-3" onClick={async () => { await ask.prompt(); setAsk(undefined); }}>{t.install}</button>
        : <p className="mt-2 font-semibold">{ios ? t.installIos : t.installOther}</p>}
    </section>
  );
}
