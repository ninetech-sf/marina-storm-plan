"use client";

import { useState } from "react";
import { dicts, LANG_NAMES, LANGS, type Lang } from "@/i18n";
import { call } from "@/lib/backend";
import { freeSlips } from "@/lib/board";
import type { Board } from "@/lib/useBoard";
import { NumberField } from "../NumberField";
import { ImportBoats } from "./ImportBoats";

type Size = { length_ft: number; beam_ft: number; draft_ft: number };
type Run = (action: () => Promise<unknown>) => Promise<boolean>;

/** The boats of a marina: add or import them, give a slip to those without one, or delete a real marina. */
export function Fleet({ lang, board, busy, run, onDeleted }: {
  lang: Lang; board: Board; busy: boolean; run: Run; onDeleted: () => void;
}) {
  const t = dicts[lang].fleet;
  const [adding, setAdding] = useState(board.boats.length === 0);
  const { marina, slips, boats, storm } = board;
  const ashore = storm ? [] : boats.filter((b) => !b.slip);
  return (
    <section className="panel p-5">
      <h2 className="text-xl font-bold">{t.title}</h2>
      <p className="mt-1 text-muted">{boats.length ? t.count(boats.length, slips.length) : t.empty}</p>
      {adding
        ? <BoatForm lang={lang} board={board} busy={busy} run={run} onClose={() => setAdding(false)} />
        : <button className="btn btn-main mt-4 w-full" onClick={() => setAdding(true)}>{t.add}</button>}
      {!storm && <ImportBoats lang={lang} board={board} busy={busy} run={run} />}
      {ashore.length > 0 && (
        <>
          <h3 className="mt-5 font-bold">{t.ashore}</h3>
          <ul className="divide-y divide-line">
            {ashore.map((boat) => (
              <li key={boat.id} className="flex items-center justify-between gap-3 py-2">
                <span className="font-semibold">{boat.name}</span>
                <SlipSelect lang={lang} board={board} size={boat} label={`${t.berth}: ${boat.name}`} hideLabel
                  onChange={(slip) => run(() => call("berth_boat", { p_boat: boat.id, p_slip: slip }))} />
              </li>
            ))}
          </ul>
        </>
      )}
      {!storm && marina.owner_id && (
        <button className="btn mt-4 w-full text-alert-ink" disabled={busy} onClick={async () => {
          if (confirm(t.deleteConfirm(marina.name)) && await run(() => call("delete_marina", { p_marina: marina.id }))) onDeleted();
        }}>{t.deleteMarina}</button>
      )}
    </section>
  );
}

function SlipSelect({ lang, board, size, value = "", label, hideLabel, onChange }: {
  lang: Lang; board: Board; size: Size; value?: string; label: string; hideLabel?: boolean; onChange: (slipId: string) => void;
}) {
  const t = dicts[lang];
  const options = freeSlips(board.slips, board.boats, board.moves, size);
  return (
    <label className="font-semibold">
      <span className={hideLabel ? "sr-only" : ""}>{label}</span>
      <select required value={value} disabled={!options.length} onChange={(e) => onChange(e.target.value)} className="field mt-1 w-full font-normal">
        <option value="">{options.length ? t.fleet.chooseSlip : t.fleet.noSlip}</option>
        {options.map((s) => <option key={s.id} value={s.id}>{s.code}, {t.exposure[s.exposure].toLowerCase()}</option>)}
      </select>
    </label>
  );
}

function BoatForm({ lang, board, busy, run, onClose }: { lang: Lang; board: Board; busy: boolean; run: Run; onClose: () => void }) {
  const t = dicts[lang].fleet;
  const sizes = dicts[lang].start;
  const [size, setSize] = useState<Size>({ length_ft: 30, beam_ft: 10, draft_ft: 3 });
  const [slip, setSlip] = useState("");
  const usable = freeSlips(board.slips, board.boats, board.moves, size).some((s) => s.id === slip) ? slip : "";
  return (
    <form className="mt-4 grid gap-3" onSubmit={async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const text = new FormData(form);
      const saved = await run(() => call("add_boat", {
        p_marina: board.marina.id, p_slip: usable, p_name: text.get("name"), p_owner_name: text.get("owner"),
        p_owner_phone: text.get("phone"), p_owner_lang: text.get("lang"),
        p_length_ft: size.length_ft, p_beam_ft: size.beam_ft, p_draft_ft: size.draft_ft,
      }));
      if (saved) onClose();
    }}>
      <label className="font-semibold">{t.name}<input name="name" required maxLength={80} className="field mt-1 w-full font-normal" /></label>
      <div className="grid grid-cols-3 items-end gap-2">
        <NumberField label={sizes.length} min={1} max={400} value={size.length_ft} onChange={(length_ft) => setSize({ ...size, length_ft })} />
        <NumberField label={sizes.beam} min={1} max={100} value={size.beam_ft} onChange={(beam_ft) => setSize({ ...size, beam_ft })} />
        <NumberField label={t.draft} min={0} max={100} value={size.draft_ft} onChange={(draft_ft) => setSize({ ...size, draft_ft })} />
      </div>
      <SlipSelect lang={lang} board={board} size={size} value={usable} label={t.slip} onChange={setSlip} />
      <label className="font-semibold">{t.owner}<input name="owner" required maxLength={120} className="field mt-1 w-full font-normal" /></label>
      <label className="font-semibold">{t.phone}<input name="phone" type="tel" maxLength={25} className="field mt-1 w-full font-normal" /></label>
      <label className="font-semibold">{t.language}
        <select name="lang" defaultValue={lang} className="field mt-1 w-full font-normal">
          {LANGS.map((l) => <option key={l} value={l}>{LANG_NAMES[l]}</option>)}
        </select>
      </label>
      <div className="flex gap-2">
        <button className="btn btn-main flex-1" disabled={busy}>{t.save}</button>
        <button type="button" className="btn" onClick={onClose}>{t.cancel}</button>
      </div>
    </form>
  );
}
