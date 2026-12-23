"use client";

import { useRef, useState } from "react";
import { dicts, errorText, LANG_NAMES, LANGS, type Lang } from "@/i18n";
import { call, errorCode } from "@/lib/backend";
import { checkRows, FIELDS, findHeader, readTable, type Line, type Options } from "@/lib/importBoats";
import type { Board } from "@/lib/useBoard";

type Loaded = { table: string[][]; header: ReturnType<typeof findHeader> };

/** Brings the boats a marina already has in another system. Nothing is saved until the person has seen every row. */
export function ImportBoats({ lang, board, busy, run }: {
  lang: Lang; board: Board; busy: boolean; run: (action: () => Promise<unknown>) => Promise<boolean>;
}) {
  const t = dicts[lang].import;
  const dialog = useRef<HTMLDialogElement>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [options, setOptions] = useState<Options>({ unit: "ft", prefix: "", lang });
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(0);

  const lines = loaded ? checkRows(loaded.table, loaded.header, options, board) : [];
  const ready = lines.flatMap((l) => l.boat ?? []);
  const unplaced = ready.filter((b) => !b.slip_id).length;

  async function choose(file?: File) {
    setLoaded(null);
    setMessage("");
    setDone(0);
    if (!file) return;
    try {
      const table = await readTable(file);
      const header = findHeader(table);
      setLoaded({ table, header });
      setOptions((o) => ({ ...o, unit: header.unit }));
    } catch (e) {
      setMessage(errorText(lang, errorCode(e)));
    }
  }

  const save = () => run(async () => {
    setMessage("");
    try {
      setDone(await call<number>("import_boats", { p_marina: board.marina.id, p_boats: ready }));
      setLoaded(null);
    } catch (e) {
      const code = errorCode(e);
      setMessage(["SLIP_TAKEN", "BOAT_EXISTS", "DOES_NOT_FIT"].includes(code ?? "") ? t.changed : errorText(lang, code));
    }
  });

  return (
    <>
      <button className="btn mt-2 w-full" onClick={() => { void choose(); dialog.current?.showModal(); }}>{t.open}</button>
      <dialog ref={dialog} aria-labelledby="import-title" className="m-auto max-h-[92dvh] w-[min(960px,calc(100vw-16px))] rounded-2xl bg-paper p-5 text-ink shadow-float backdrop:bg-side/60 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <h2 id="import-title" className="display text-2xl">{t.title}</h2>
          <button className="btn" onClick={() => dialog.current?.close()}>{t.close}</button>
        </div>
        <p className="mt-2 max-w-prose text-muted">{t.intro}</p>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 basis-64 font-semibold">{t.file}
            <input key={done} type="file" accept=".xlsx,.csv,.tsv,.txt" onChange={(e) => choose(e.target.files?.[0])}
              className="field mt-1 w-full py-2 font-normal file:mr-3 file:font-semibold file:text-primary" />
          </label>
          <a className="btn" href="/sample-boats.csv" download>{t.sample}</a>
        </div>
        {message && <p role="alert" className="mt-4 rounded-xl bg-alert-50 p-3 font-semibold text-alert-ink">{message}</p>}
        {done > 0 && <p role="status" className="mt-4 rounded-xl bg-primary-50 p-3 font-semibold">{t.done(done)}</p>}
        {loaded && (
          <>
            <Columns lang={lang} loaded={loaded} onChange={setLoaded} />
            <div className="mt-4 grid gap-3 sm:grid-cols-3 sm:items-end">
              <label className="text-sm font-semibold">{t.unit}
                <select value={options.unit} onChange={(e) => setOptions({ ...options, unit: e.target.value as Options["unit"] })} className="field mt-1 w-full text-base font-normal">
                  <option value="ft">{t.ft}</option><option value="m">{t.m}</option>
                </select>
              </label>
              <label className="text-sm font-semibold">{t.prefix}
                <input type="tel" placeholder="+1" maxLength={5} value={options.prefix} onChange={(e) => setOptions({ ...options, prefix: e.target.value })} className="field mt-1 w-full text-base font-normal" />
              </label>
              <label className="text-sm font-semibold">{t.language}
                <select value={options.lang} onChange={(e) => setOptions({ ...options, lang: e.target.value as Lang })} className="field mt-1 w-full text-base font-normal">
                  {LANGS.map((l) => <option key={l} value={l}>{LANG_NAMES[l]}</option>)}
                </select>
              </label>
            </div>
            <p role="status" className="mt-5 flex flex-wrap gap-x-4 font-bold">
              <span>{t.ready(ready.length)}</span>
              {unplaced > 0 && <span className="text-wait-ink">{t.unplaced(unplaced)}</span>}
              {ready.length < lines.length && <span className="text-alert-ink">{t.skipped(lines.length - ready.length)}</span>}
            </p>
            <Preview lang={lang} lines={lines} />
            {unplaced > 0 && <p className="mt-3 text-muted">{t.later}</p>}
            <button className="btn btn-main mt-4 w-full" disabled={busy || !ready.length} onClick={save}>{t.save(ready.length)}</button>
          </>
        )}
      </dialog>
    </>
  );
}

function Columns({ lang, loaded, onChange }: { lang: Lang; loaded: Loaded; onChange: (next: Loaded) => void }) {
  const t = dicts[lang].import;
  const { table, header } = loaded;
  return (
    <fieldset className="mt-5">
      <legend className="font-bold">{t.columns}</legend>
      <div className="mt-2 grid grid-cols-2 items-end gap-3 sm:grid-cols-3">
        {FIELDS.map((field) => (
          <label key={field} className="min-w-0 text-sm font-semibold">{t.fields[field]}
            <select value={header.columns[field] ?? ""} className="field mt-1 w-full text-base font-normal"
              onChange={(e) => onChange({ table, header: { ...header, columns: { ...header.columns, [field]: e.target.value === "" ? undefined : Number(e.target.value) } } })}>
              <option value="">{t.none}</option>
              {table[header.row].map((title, i) => title.trim() && <option key={i} value={i}>{title}</option>)}
            </select>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Preview({ lang, lines }: { lang: Lang; lines: Line[] }) {
  const t = dicts[lang].import;
  // What needs a look goes first.
  const weight = (l: Line) => (l.skip ? 0 : l.notices.length ? 1 : 2);
  return (
    <div tabIndex={0} role="region" aria-label={t.result} className="mt-2 max-h-80 overflow-auto rounded-xl border border-line">
      <table className="w-full text-left text-sm">
        <thead className="sticky top-0 bg-mist">
          <tr>{[t.row, t.fields.name, t.fields.owner, t.result].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">
          {[...lines].sort((a, b) => weight(a) - weight(b)).map((l) => (
            <tr key={l.row} className="align-top">
              <td className="px-3 py-2 tabular-nums text-muted">{l.row}</td>
              <td className="px-3 py-2"><b>{l.name || "—"}</b>{l.boat && <span className="block whitespace-nowrap text-muted">{l.boat.length_ft} × {l.boat.beam_ft} × {l.boat.draft_ft} ft</span>}</td>
              <td className="px-3 py-2">{l.boat?.owner_name ?? "—"}{l.boat?.owner_phone && <span className="block whitespace-nowrap text-muted">{l.boat.owner_phone}</span>}</td>
              <td className="px-3 py-2">
                {l.skip && <span className="font-semibold text-alert-ink">{t.skip[l.skip]}</span>}
                {l.boat?.slip_id && <span className="block">{t.place(l.slip)}</span>}
                {l.notices.map((n) => <span key={n} className="block font-semibold text-wait-ink">{t.notice[n]}{l.slip && n.startsWith("slip") && ` (${l.slip})`}</span>)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
