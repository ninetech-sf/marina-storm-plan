"use client";

import { useState } from "react";
import { dicts, type Lang } from "@/i18n";
import { NhcStorms } from "./NhcStorms";

const HOURS = [24, 36, 48, 72];

export function StormForm({ lang, busy, example, onActivate }: {
  lang: Lang; busy: boolean; example: boolean; onActivate: (name: string, arrivesAt: string) => void;
}) {
  const t = dicts[lang].board;
  const [name, setName] = useState(example ? t.stormDefault : "");
  const [hours, setHours] = useState(48);
  return (
    <form className="panel p-5"
      onSubmit={(e) => {
        e.preventDefault();
        onActivate(name, new Date(Date.now() + hours * 3_600_000).toISOString());
      }}>
      <h2 className="display text-2xl">{t.calmTitle}</h2>
      <p className="mt-2 text-muted">{t.calmText}</p>
      <NhcStorms lang={lang} onPick={setName} />
      <label className="mt-5 block font-semibold" htmlFor="storm-name">{t.stormName}</label>
      <input id="storm-name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)}
        className="field mt-1 w-full text-base" />
      <fieldset className="mt-5">
        <legend className="font-semibold">{t.arrivesIn}</legend>
        <div className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {HOURS.map((h) => (
            <label key={h} className="choice flex min-h-11 items-center justify-center font-semibold">
              <input type="radio" name="hours" className="sr-only" checked={hours === h} onChange={() => setHours(h)} />
              {t.inHours(h)}
            </label>
          ))}
        </div>
      </fieldset>
      <button className="btn btn-main mt-5 w-full" disabled={busy}>{t.activate}</button>
    </form>
  );
}
