"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { dicts, errorText, type Lang } from "@/i18n";
import { backend, call, errorCode, inDemo } from "@/lib/backend";
import { stormTotals, type PastStorm } from "@/lib/history";
import { BuiltWith } from "./BuiltWith";
import { Header } from "./Header";

type Loaded = { name: string; timezone: string; storms: PastStorm[] };

async function load(): Promise<Loaded | null> {
  const db = backend();
  const { data: auth } = await db.auth.getSession();
  if (!auth.session && !inDemo()) return null;
  const { data, error } = await db.from("marinas").select("id,name,timezone").order("owner_id", { nullsFirst: false }).limit(1);
  if (error) throw new Error("offline");
  const [marina] = data as { id: string; name: string; timezone: string }[];
  return marina ? { ...marina, storms: await call<PastStorm[]>("storm_history", { p_marina: marina.id }) } : null;
}

export function History({ lang }: { lang: Lang }) {
  const t = dicts[lang].history;
  const [data, setData] = useState<Loaded | null>();
  const [error, setError] = useState("");
  useEffect(() => { void load().then(setData, (e) => setError(errorText(lang, errorCode(e)))); }, [lang]);

  return (
    <div className="min-h-dvh bg-mist">
      <Header lang={lang} dark>
        <Link className="btn border-side-ink/40 bg-transparent hover:bg-primary" href={`/${lang}/marina`}>{dicts[lang].board.title}</Link>
      </Header>
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        {!data ? (
          <p className="py-14 text-center text-lg" role="status">{error || (data === null ? dicts[lang].board.noSession : dicts[lang].board.loading)}</p>
        ) : (
          <>
            <p className="text-muted">{data.name}</p>
            <h1 className="display text-3xl sm:text-4xl">{t.title}</h1>
            <Totals lang={lang} storms={data.storms} />
            {data.storms.length === 0 && <p className="panel mt-5 p-5">{t.empty}</p>}
            {data.storms.map((s, i) => <Storm key={s.id} lang={lang} storm={s} timezone={data.timezone} open={i === 0} />)}
          </>
        )}
      </main>
      <BuiltWith lang={lang} />
    </div>
  );
}

function Totals({ lang, storms }: { lang: Lang; storms: PastStorm[] }) {
  const t = dicts[lang].history;
  const sum = stormTotals(storms);
  const cells: [string, string][] = [
    [t.storms, String(storms.length)],
    [t.safeRate, sum.safeRate === null ? "-" : `${sum.safeRate}%`],
    [t.moved, String(sum.moved)],
    [t.answerTime, sum.answerMinutes === null ? "-" : t.duration(Math.floor(sum.answerMinutes / 60), sum.answerMinutes % 60)],
  ];
  return (
    <dl className="panel mt-5 grid grid-cols-2 gap-px overflow-hidden bg-line lg:grid-cols-4">
      {cells.map(([label, value]) => (
        <div key={label} className="flex flex-col-reverse justify-end bg-paper px-4 py-3 sm:px-5">
          <dd className="mt-1 text-3xl font-extrabold tracking-tight tabular-nums">{value}</dd>
          <dt className="text-sm font-semibold text-muted">{label}</dt>
        </div>
      ))}
    </dl>
  );
}

function Storm({ lang, storm, timezone, open }: { lang: Lang; storm: PastStorm; timezone: string; open: boolean }) {
  const t = dicts[lang];
  const date = (at: string | null) => at
    ? new Intl.DateTimeFormat(lang, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: timezone }).format(new Date(at)) : "-";
  const silent = storm.boats - storm.answered;
  const parts = [
    [t.states.ready, storm.ready, "bg-primary"], [t.states.departed, storm.departed, "bg-side"],
    [t.states.in_progress, storm.answered - storm.ready - storm.departed, "bg-wait"], [t.states.no_response, silent, "bg-alert"],
  ] as const;
  return (
    <section className="panel mt-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-2xl font-bold">{storm.name}</h2>
        <p className="font-semibold text-muted">{storm.closed_at ? t.history.closed : t.history.active}</p>
      </div>
      <p className="mt-1 text-muted">
        {t.history.activated}: {date(storm.activated_at)}. {t.board.arrives}: {date(storm.arrives_at)}.
        {storm.closed_at && ` ${t.history.closedAt}: ${date(storm.closed_at)}.`}
      </p>
      <div className="mt-4 flex h-4 gap-0.5 overflow-hidden rounded-lg" aria-hidden>
        {parts.map(([label, n, color]) => n > 0 && <span key={label} className={color} style={{ flexGrow: n }} />)}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
        {parts.map(([label, n, color]) => (
          <li key={label} className="flex items-center gap-2"><span className={`size-3 rounded-sm ${color}`} aria-hidden /><strong className="tabular-nums">{n}</strong> {label}</li>
        ))}
        <li><strong className="tabular-nums">{storm.photos}</strong> {t.photos.title.toLowerCase()}</li>
      </ul>
      {storm.moves.length > 0 && (
        <details className="mt-4" open={open}>
          <summary className="flex min-h-11 cursor-pointer items-center font-bold">{t.history.moves(storm.moves.length)}</summary>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t.history.moves(storm.moves.length)}>
            <table className="w-full min-w-[760px] text-left">
              <thead className="text-sm text-muted">
                <tr>{[t.sheet.boat, t.sheet.from, t.sheet.to, t.sheet.state, t.history.decidedBy, t.history.decidedAt, t.history.doneAt, t.crew.movedBy].map((h) => <th key={h} className="py-2 pr-4 font-semibold">{h}</th>)}</tr>
              </thead>
              <tbody>
                {storm.moves.map((m) => (
                  <tr key={m.id} className="border-t border-line">
                    <td className="py-2 pr-4 font-semibold">{m.boat}</td><td className="pr-4">{m.from}</td><td className="pr-4">{m.to}</td>
                    <td className="pr-4">{t.history.moveStates[m.status]}</td><td className="pr-4">{(m.decided_at && m.decided_by) ?? "-"}</td>
                    <td className="pr-4 whitespace-nowrap">{date(m.decided_at)}</td><td className="pr-4 whitespace-nowrap">{date(m.done_at)}</td><td>{m.done_by ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}
