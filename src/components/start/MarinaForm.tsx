"use client";

import { useState } from "react";
import { dicts, errorText, type Lang } from "@/i18n";
import { call, errorCode } from "@/lib/backend";
import { layoutDocks, mapSize, MAX_DOCKS, MAX_SLIPS, type Dock } from "@/lib/layout";
import type { Exposure } from "@/lib/relocation";
import { MarinaMap } from "../MarinaMap";
import { NumberField } from "../NumberField";

type DraftDock = Dock & { key: string };
const newDock = (exposure: Exposure): DraftDock => ({ key: crypto.randomUUID(), slips: 8, length_ft: 45, beam_ft: 15, depth_ft: 8, exposure });
const zones = () => Intl.supportedValuesOf("timeZone").filter((z) => z.includes("/"));

export function MarinaForm({ lang, email, onCreated }: { lang: Lang; email: string; onCreated: () => void }) {
  const t = dicts[lang].start;
  const [name, setName] = useState("");
  const [timezone, setTimezone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [docks, setDocks] = useState<DraftDock[]>(() => [newDock(1), newDock(3)]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const change = (i: number, part: Partial<Dock>) => setDocks(docks.map((d, n) => (n === i ? { ...d, ...part } : d)));
  const slips = layoutDocks(docks.map((d) => ({ ...d, slips: Math.min(MAX_SLIPS, Math.max(1, Math.trunc(d.slips) || 1)) })));

  return (
    <main className="mx-auto grid max-w-[1320px] items-start gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <form onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          await call("create_marina", { p_name: name, p_timezone: timezone, p_docks: docks });
          onCreated();
        } catch (e) {
          setError(errorText(lang, errorCode(e)));
          setBusy(false);
        }
      }}>
        <h1 className="display text-3xl sm:text-4xl">{t.formTitle}</h1>
        <p className="mt-2 text-muted">{t.formText}</p>
        <p className="mt-1 break-words text-sm text-muted">{t.signedInAs(email)}</p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <label className="font-semibold">{t.name}
            <input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className="field mt-1 w-full font-normal" />
          </label>
          <label className="font-semibold">{t.timezone}
            <select value={timezone} onChange={(e) => setTimezone(e.target.value)} className="field mt-1 w-full font-normal">
              {[...new Set([timezone, ...zones()])].map((z) => <option key={z} value={z}>{z.replaceAll("_", " ")}</option>)}
            </select>
          </label>
        </div>
        {docks.map((dock, i) => {
          const letter = String.fromCharCode(65 + i);
          return (
            <fieldset key={dock.key} className="panel mt-4 p-4">
              <legend className="sr-only">{t.dock(letter)}</legend>
              <div className="flex min-h-11 items-center justify-between gap-3">
                <p className="text-lg font-bold" aria-hidden>{t.dock(letter)}</p>
                {docks.length > 1 && (
                  <button type="button" className="btn" onClick={() => setDocks(docks.filter((_, n) => n !== i))}>{t.removeDock(letter)}</button>
                )}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <NumberField label={t.slips} min={1} max={MAX_SLIPS} step={1} value={dock.slips} onChange={(slips) => change(i, { slips })} />
                <NumberField label={t.length} min={10} max={400} value={dock.length_ft} onChange={(length_ft) => change(i, { length_ft })} />
                <NumberField label={t.beam} min={4} max={100} value={dock.beam_ft} onChange={(beam_ft) => change(i, { beam_ft })} />
                <NumberField label={t.depth} min={1} max={100} value={dock.depth_ft} onChange={(depth_ft) => change(i, { depth_ft })} />
              </div>
              <fieldset className="mt-3">
                <legend className="font-semibold">{t.exposure}</legend>
                <div className="mt-1 grid grid-cols-3 gap-2">
                  {([1, 2, 3] as const).map((level) => (
                    <label key={level} className="choice flex min-h-11 items-center justify-center px-1 text-center text-sm font-semibold">
                      <input type="radio" name={`exposure-${dock.key}`} className="sr-only" checked={dock.exposure === level} onChange={() => change(i, { exposure: level })} />
                      {dicts[lang].exposure[level]}
                    </label>
                  ))}
                </div>
              </fieldset>
            </fieldset>
          );
        })}
        {docks.length < MAX_DOCKS && (
          <button type="button" className="btn mt-4 w-full" onClick={() => setDocks([...docks, newDock(2)])}>{t.addDock}</button>
        )}
        {error && <p role="alert" className="mt-4 rounded-xl bg-alert-50 p-3 font-semibold text-alert-ink">{error}</p>}
        <button className="btn btn-main mt-4 w-full" disabled={busy}>{t.create}</button>
      </form>
      <figure className="panel min-w-0 overflow-hidden max-lg:order-first max-lg:max-w-lg lg:sticky lg:top-4">
        <div className="max-h-[80dvh] overflow-auto">
          <div style={{ minWidth: mapSize(slips).width * 0.4 }}><MarinaMap lang={lang} slips={slips} boats={[]} label={t.preview} /></div>
        </div>
        <figcaption className="border-t border-line px-4 py-3 font-semibold">{name.trim() || t.preview}</figcaption>
      </figure>
    </main>
  );
}
