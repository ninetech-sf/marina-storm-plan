"use client";

import { dicts, type Lang } from "@/i18n";
import { CopyButton } from "../CopyButton";
import { QrButton } from "../Qr";

/** Gives the dock crew its own page, without an account and without contact details. */
export function CrewLink({ lang, marina, busy, onSet, onWatch }: {
  lang: Lang; marina: { name: string; crew_token: string | null }; busy: boolean; onSet: (on: boolean) => void; onWatch: () => void;
}) {
  const t = dicts[lang].crew;
  const path = `/${lang}/crew/${marina.crew_token}`;
  return (
    <section className="mt-4 rounded-xl border border-line p-4">
      <h3 className="font-bold">{t.linkTitle}</h3>
      <p className="mt-1 text-sm text-muted">{t.linkText}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {marina.crew_token ? (
          <>
            <a className="btn btn-main" target="_blank" rel="noreferrer"
              href={`https://wa.me/?text=${encodeURIComponent(t.message(marina.name, location.origin + path))}`}>{dicts[lang].share.whatsapp}</a>
            <a className="btn" href={path} target="_blank" rel="noreferrer">{t.open}</a>
            <CopyButton lang={lang} path={path} />
            <button className="btn" disabled={busy} onClick={() => { if (confirm(t.turnOffConfirm)) onSet(false); }}>{t.turnOff}</button>
            <QrButton lang={lang} path={path} onWatch={onWatch} />
          </>
        ) : (
          <button className="btn btn-main" disabled={busy} onClick={() => onSet(true)}>{t.create}</button>
        )}
      </div>
    </section>
  );
}
