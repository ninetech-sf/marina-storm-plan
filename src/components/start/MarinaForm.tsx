"use client";

import { useState } from "react";
import { dicts, errorText, type Lang } from "@/i18n";
import { call, errorCode } from "@/lib/backend";
import { layoutDocks, mapSize, MAX_DOCKS, MAX_SLIPS, type Dock } from "@/lib/layout";
import type { Exposure } from "@/lib/relocation";
import { readPlan, type MarinaPlan } from "@/lib/marinaPlan";
import { PLAN_DOCKS, PLAN_SLIPS, sameScale, slipsAlong, type Line } from "@/lib/planDocks";
import { MarinaMap } from "../MarinaMap";
import { NumberField } from "../NumberField";
import { DockLines } from "./DockLines";

type DraftDock = Dock & { key: string; line: Line };
const NO_LINE: Line = { x1: 350, y1: 150, x2: 650, y2: 150, sides: "both" };
const SIDES = ["both", "left", "right"] as const;
const newDock = (exposure: Exposure): DraftDock => ({ key: crypto.randomUUID(), slips: 8, length_ft: 45, beam_ft: 15, depth_ft: 8, exposure, line: NO_LINE });
const zones = () => Intl.supportedValuesOf("timeZone").filter((z) => z.includes("/"));

export function MarinaForm({ lang, email, onCreated }: { lang: Lang; email: string; onCreated: () => void }) {
  const t = dicts[lang].start;
  const [name, setName] = useState("");
  const [timezone, setTimezone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [docks, setDocks] = useState<DraftDock[]>(() => [newDock(1), newDock(3)]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [plan, setPlan] = useState<MarinaPlan | null>(null);
  const [reading, setReading] = useState(false);
  const change = (i: number, part: Partial<DraftDock>) => setDocks(docks.map((d, n) => (n === i ? { ...d, ...part } : d)));
  const [maxDocks, maxSlips] = plan ? [PLAN_DOCKS, PLAN_SLIPS] : [MAX_DOCKS, MAX_SLIPS];
  const usable = docks.map((d) => ({
    ...d, slips: Math.min(maxSlips, Math.max(1, Math.trunc(d.slips) || 1)), length_ft: d.length_ft || 1, beam_ft: d.beam_ft || 1,
  }));
  const slips = plan ? usable.flatMap((d, i) => slipsAlong(d.line, d, i)) : layoutDocks(usable);
  // On a plan, the next dock starts with the size and scale of the last one.
  const addDock = (line = NO_LINE) => {
    const last = plan && usable.at(-1);
    setDocks([...docks, last ? { ...last, key: crypto.randomUUID(), line, slips: sameScale(line, last) } : { ...newDock(2), line, slips: plan ? 16 : 8 }]);
  };
  const loadPlan = async (load: () => Promise<Blob>) => {
    setReading(true);
    setError("");
    try {
      setPlan(await readPlan(await load()));
      setDocks([]);
    } catch (e) {
      setError(errorText(lang, errorCode(e)));
    }
    setReading(false);
  };
  const save = () => {
    const marina = { p_name: name, p_timezone: timezone };
    if (!plan) return call("create_marina", { ...marina, p_docks: docks.map(({ slips, length_ft, beam_ft, depth_ft, exposure }) => ({ slips, length_ft, beam_ft, depth_ft, exposure })) });
    return call("create_marina_from_plan", {
      ...marina, p_image: plan.image, p_height: plan.height,
      p_docks: docks.map((d, i) => ({
        length_ft: d.length_ft, beam_ft: d.beam_ft, depth_ft: d.depth_ft, exposure: d.exposure,
        spots: slipsAlong(d.line, d, i).map((s) => ({ x: s.map_x, y: s.map_y, w: s.map_width, h: s.map_height, r: s.map_rotation })),
      })),
    });
  };

  return (
    <main className={`mx-auto grid max-w-[1320px] items-start gap-6 px-4 py-8 sm:px-6 ${plan ? "lg:grid-cols-[minmax(0,2fr)_minmax(0,5fr)]" : "lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]"}`}>
      <form onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          await save();
          onCreated();
        } catch (e) {
          setError(errorText(lang, errorCode(e)));
          setBusy(false);
        }
      }}>
        <h1 className="display text-3xl sm:text-4xl">{t.formTitle}</h1>
        <p className="mt-2 text-muted">{t.formText}</p>
        <p className="mt-1 break-words text-sm text-muted">{t.signedInAs(email)}</p>
        <div className={`mt-6 grid gap-4 ${plan ? "" : "sm:grid-cols-2"}`}>
          <label className="font-semibold">{t.name}
            <input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className="field mt-1 w-full font-normal" />
          </label>
          <label className="font-semibold">{t.timezone}
            <select value={timezone} onChange={(e) => setTimezone(e.target.value)} className="field mt-1 w-full font-normal">
              {[...new Set([timezone, ...zones()])].map((z) => <option key={z} value={z}>{z.replaceAll("_", " ")}</option>)}
            </select>
          </label>
        </div>
        <section className="mt-4 rounded-2xl bg-water p-4">
          <h2 className="font-bold">{plan ? t.planDraw : t.planTitle}</h2>
          <p className="mt-1">{plan ? t.planHow : t.planText}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {plan ? (
              <button type="button" className="btn" onClick={() => { setPlan(null); setDocks([newDock(1), newDock(3)]); }}>{t.planRemove}</button>
            ) : (
              <>
                <label className={`btn cursor-pointer focus-within:outline-2 focus-within:outline-focus ${reading ? "opacity-60" : ""}`}>
                  {reading ? t.planReading : t.planUpload}
                  <input type="file" accept="image/*,application/pdf" className="sr-only" disabled={reading} onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) void loadPlan(async () => file);
                  }} />
                </label>
                <button type="button" className="btn" disabled={reading} onClick={() => loadPlan(async () => (await fetch("/sample-plan.jpg")).blob())}>{t.planSample}</button>
              </>
            )}
          </div>
        </section>
        {docks.map((dock, i) => {
          const letter = String.fromCharCode(65 + i);
          return (
            <fieldset key={dock.key} className="panel mt-4 p-4">
              <legend className="sr-only">{t.dock(letter)}</legend>
              <div className="flex min-h-11 items-center justify-between gap-3">
                <p className="text-lg font-bold" aria-hidden>{t.dock(letter)}</p>
                {(plan || docks.length > 1) && (
                  <button type="button" className="btn" onClick={() => setDocks(docks.filter((_, n) => n !== i))}>{t.removeDock(letter)}</button>
                )}
              </div>
              <div className={`mt-3 grid grid-cols-2 gap-3 ${plan ? "" : "sm:grid-cols-4"}`}>
                <NumberField label={t.slips} min={1} max={maxSlips} step={1} value={dock.slips} onChange={(slips) => change(i, { slips })} />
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
              {plan && (
                <label className="mt-3 block font-semibold">{t.sides}
                  <select className="field mt-1 w-full font-normal" value={dock.line.sides} onChange={(e) => change(i, { line: { ...dock.line, sides: e.target.value as Line["sides"] } })}>
                    {SIDES.map((side) => <option key={side} value={side}>{t.sideNames[side]}</option>)}
                  </select>
                </label>
              )}
            </fieldset>
          );
        })}
        {docks.length < maxDocks && (
          <button type="button" className="btn mt-4 w-full" onClick={() => addDock()}>{t.addDock}</button>
        )}
        {error && <p role="alert" className="mt-4 rounded-xl bg-alert-50 p-3 font-semibold text-alert-ink">{error}</p>}
        <button className="btn btn-main mt-4 w-full" disabled={busy || !docks.length}>{t.create}</button>
      </form>
      <figure className={`panel min-w-0 overflow-hidden max-lg:order-first ${plan ? "" : "max-lg:max-w-lg"} lg:sticky lg:top-4`}>
        <div className="max-h-[80dvh] overflow-auto">
          <div style={{ minWidth: plan ? undefined : mapSize(slips).width * 0.4 }}>
            <MarinaMap lang={lang} slips={slips} boats={[]} plan={plan} label={t.preview}>
              {plan && (
                <DockLines height={plan.height} lines={docks.map((d) => d.line)} onAdd={docks.length < maxDocks ? addDock : undefined}
                  onChange={(i, line) => change(i, { line })}
                  label={(i, end) => `${t.dock(String.fromCharCode(65 + i))}: ${end === 1 ? t.dockStart : t.dockEnd}`} />
              )}
            </MarinaMap>
          </div>
        </div>
        <figcaption className="border-t border-line px-4 py-3 font-semibold">{name.trim() || t.preview}</figcaption>
      </figure>
    </main>
  );
}
