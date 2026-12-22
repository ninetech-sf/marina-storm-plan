"use client";

import { useEffect, useState } from "react";
import { dicts, type Lang } from "@/i18n";
import type { ActiveStorm } from "@/lib/nhc";

/** Real storms being tracked now. Picking one fills in its name. */
export function NhcStorms({ lang, onPick }: { lang: Lang; onPick: (name: string) => void }) {
  const t = dicts[lang].nhc;
  const [storms, setStorms] = useState<ActiveStorm[]>();
  useEffect(() => {
    void fetch("/api/storms").then((r) => (r.ok ? r.json() : Promise.reject(r.status))).then(setStorms, () => {});
  }, []);
  if (!storms) return null;
  return (
    <div className="mt-5 rounded-xl bg-water-50 p-3">
      <p className="font-semibold">{t.title}</p>
      {storms.length === 0 ? <p className="text-sm text-muted">{t.none}</p> : (
        <ul className="mt-1 space-y-1">
          {storms.map((s) => {
            const name = [t.kinds[s.kind], s.name].filter(Boolean).join(" ");
            return (
              <li key={s.id} className="flex flex-wrap items-center gap-2">
                <button type="button" className="btn" onClick={() => onPick(name)}>{name}</button>
                {s.advisory && <a href={s.advisory} target="_blank" rel="noreferrer" className="flex min-h-11 items-center font-semibold underline underline-offset-4">{t.advisory}</a>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
