"use client";

import { useState } from "react";
import { dicts, type Lang } from "@/i18n";

/** Asked once per phone, so the marina knows who moved each boat. */
export function CrewName({ lang, name, onSave }: { lang: Lang; name: string; onSave: (name: string) => void }) {
  const t = dicts[lang].crew;
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(name);
  if (name && !editing) {
    return (
      <p className="mb-4 flex items-center justify-between gap-3 text-lg">
        <span>{t.movedBy}: <strong className="break-words">{name}</strong></span>
        <button className="btn min-h-12 shrink-0" onClick={() => { setText(name); setEditing(true); }}>{t.changeName}</button>
      </p>
    );
  }
  return (
    <form className="panel mb-5 p-5" onSubmit={(e) => { e.preventDefault(); onSave(text); setEditing(false); }}>
      <label className="text-xl font-bold" htmlFor="crew-name">{t.yourName}</label>
      <p className="mt-1 text-muted" id="crew-name-why">{t.nameWhy}</p>
      <div className="mt-3 flex gap-2">
        <input id="crew-name" required maxLength={60} pattern=".*\S.*" autoComplete="name" aria-describedby="crew-name-why" value={text}
          onChange={(e) => setText(e.target.value)} className="field min-h-14 min-w-0 flex-1 text-lg" />
        <button className="btn btn-main min-h-14">{t.saveName}</button>
      </div>
    </form>
  );
}
