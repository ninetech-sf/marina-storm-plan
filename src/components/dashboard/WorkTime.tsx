"use client";

import { useState } from "react";
import { dicts, type Lang } from "@/i18n";
import { MARGIN_HOURS, workTime } from "@/lib/worktime";

const CREWS = [1, 2, 3, 4, 6, 8];
const MINUTES = [20, 30, 45, 60, 90];

/** Tells the marina when the moves must start to finish safely before the storm. */
export function WorkTime({ lang, moves, arrivesAt, now, timezone }: {
  lang: Lang; moves: number; arrivesAt: string; now: number; timezone: string;
}) {
  const t = dicts[lang].work;
  const [crews, setCrews] = useState(2);
  const [minutesPerMove, setMinutes] = useState(45);
  const { minutes, startBy, late } = workTime({ moves, crews, minutesPerMove, arrivesAt, now });
  const when = new Intl.DateTimeFormat(lang, { weekday: "long", hour: "numeric", minute: "2-digit", timeZone: timezone }).format(startBy);
  return (
    <div className={`mt-4 rounded-xl p-4 ${late ? "bg-alert-50" : "bg-water-50"}`}>
      <p role="status"><strong className="block text-lg">{late ? t.late : t.startBy(when)}</strong>
        {t.takes(moves, Math.floor(minutes / 60), minutes % 60, MARGIN_HOURS)}</p>
      <div className="mt-3 grid grid-cols-2 items-end gap-2">
        <label className="text-sm font-semibold">{t.crews}
          <select className="field mt-1 w-full text-base" value={crews} onChange={(e) => setCrews(Number(e.target.value))}>
            {CREWS.map((n) => <option key={n}>{n}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold">{t.perMove}
          <select className="field mt-1 w-full text-base" value={minutesPerMove} onChange={(e) => setMinutes(Number(e.target.value))}>
            {MINUTES.map((n) => <option key={n}>{n}</option>)}
          </select>
        </label>
      </div>
    </div>
  );
}
