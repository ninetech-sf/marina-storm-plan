"use client";

import { useEffect, useState } from "react";
import { dicts, errorText, type Lang } from "@/i18n";
import { call } from "@/lib/backend";
import { timeLeft } from "@/lib/board";
import { showDone, type CrewMove, type CrewPlan, type DoneOp } from "@/lib/crew";
import { useOutbox } from "@/lib/useOutbox";
import { useCrewName } from "@/lib/useCrewName";
import { CrewName } from "./CrewName";
import { InstallHint } from "./InstallHint";

/** Big targets and few words: it is read on a dock, in the wind, with wet hands. */
export function CrewPage({ lang, token, initial, loadedAt }: { lang: Lang; token: string; initial: CrewPlan; loadedAt: number }) {
  const t = dicts[lang].crew;
  const { plan: saved, ops, offline, stored, refused, add } = useOutbox<CrewPlan, DoneOp>({
    key: `holdfast-crew-${token}`, initial, poll: true,
    load: () => call("get_crew_plan", { p_token: token }),
    send: (op) => call("complete_crew_move", { p_token: token, p_move: op.move, p_done_at: op.at, p_by: op.by }),
  });
  const [name, setName] = useCrewName();
  // A page opened without signal carries the time of an older visit, so the phone's own clock counts down.
  const [now, setNow] = useState(loadedAt);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick);
    const timer = setInterval(tick, 60_000);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, []);
  const plan = showDone(saved, ops);
  const todo = plan.moves.filter((m) => m.status === "approved");
  const done = plan.moves.filter((m) => m.status === "done");
  const [next, ...then] = todo;
  const time = new Intl.DateTimeFormat(lang, { hour: "numeric", minute: "2-digit", timeZone: plan.timezone });
  const when = new Intl.DateTimeFormat(lang, { weekday: "long", hour: "numeric", minute: "2-digit", timeZone: plan.timezone });
  const left = plan.arrives_at ? timeLeft(plan.arrives_at, now) : null;
  const waiting = new Set(ops.map((o) => o.move));

  if (refused?.code === "NOT_FOUND") {
    return <main className="mx-auto max-w-xl px-4 py-16"><p className="text-xl font-semibold" role="alert">{t.turnedOff}</p></main>;
  }

  const mark = (m: CrewMove) => {
    if (confirm(t.confirm(m.boat, m.to))) void add((list) => [...list, { move: m.id, at: new Date().toISOString(), by: name }]);
  };
  const size = (m: CrewMove) => `${m.length_ft} × ${m.beam_ft} × ${m.draft_ft} ft`;
  const refusedBoat = plan.moves.find((m) => m.id === refused?.op?.move)?.boat;

  return (
    <>
      <div className="bg-side text-paper">
        <div className="mx-auto max-w-xl px-4 pt-2 pb-6">
          <p className="font-semibold">{plan.marina_name}, {t.title.toLowerCase()}</p>
          <h1 className="display mt-1 text-4xl">{plan.storm_name ?? dicts[lang].board.calmTitle}</h1>
          {plan.arrives_at && (
            <p className="mt-3 text-lg">
              <strong>{left ? dicts[lang].board.timeLeft(left.days, left.hours) : dicts[lang].board.arrived}</strong>
              <br />{dicts[lang].board.arrives}: {when.format(new Date(plan.arrives_at))}
            </p>
          )}
          {plan.moves.length > 0 && (
            <>
              <p className="mt-4 font-semibold" role="status">{t.progress(done.length, plan.moves.length)}</p>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-side-ink/25" aria-hidden>
                <div className="h-full rounded-full bg-water-deep transition-[width] motion-reduce:transition-none" style={{ width: `${(100 * done.length) / plan.moves.length}%` }} />
              </div>
            </>
          )}
        </div>
      </div>
      {offline && <p role="status" className="bg-wait-50 text-wait-ink"><span className="mx-auto block max-w-xl px-4 py-3 font-semibold">{stored ? dicts[lang].offline.noSignal : dicts[lang].errors.offline}</span></p>}
      <main className="mx-auto max-w-xl px-4 pt-5 pb-12">
        {refused && <p role="alert" className="mb-4 rounded-xl bg-alert-50 p-4 font-semibold text-alert-ink">{refusedBoat && `${refusedBoat}: `}{errorText(lang, refused.code)}</p>}
        {!plan.storm_name ? <p className="text-lg">{t.calm}</p>
          : !plan.moves.length ? <p className="text-lg">{t.none}</p>
          : !next && <p className="rounded-xl bg-primary-50 p-4 text-lg font-semibold text-primary-hover">✓ {t.allDone}</p>}

        {next && name !== undefined && <CrewName lang={lang} name={name} onSave={setName} />}
        {next && (
          <section className="panel p-5" aria-labelledby="next-boat">
            <p className="font-semibold text-muted">{t.next}</p>
            <h2 id="next-boat" className="display mt-1 text-3xl">{next.boat}</h2>
            <p className="mt-1 text-muted">{size(next)}</p>
            <p className="mt-4 flex items-center gap-4 text-5xl font-extrabold tracking-tight">
              <span className="text-muted">{next.from}</span><span aria-hidden>→</span><span className="text-primary">{next.to}</span>
            </p>
            {name && <button className="btn btn-main mt-5 min-h-16 w-full text-xl" onClick={() => mark(next)}>{t.markDone}</button>}
          </section>
        )}
        {then.length > 0 && (
          <section className="mt-8">
            <h2 className="text-xl font-bold">{t.then}</h2>
            <ul className="mt-2">
              {then.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-3 border-t border-line py-3">
                  <p><strong className="block text-lg">{m.boat}</strong><span className="text-lg">{m.from} → <strong>{m.to}</strong></span><span className="block text-muted">{size(m)}</span></p>
                  {name && <button className="btn min-h-12 shrink-0" aria-label={`${t.markDone}: ${m.boat}`} onClick={() => mark(m)}>{t.markDone}</button>}
                </li>
              ))}
            </ul>
          </section>
        )}
        {done.length > 0 && (
          <section className="mt-8">
            <h2 className="text-xl font-bold">{t.done}</h2>
            <ul className="mt-2">
              {done.map((m) => (
                <li key={m.id} className="flex items-baseline justify-between gap-3 border-t border-line py-3">
                  <p><strong>{m.boat}</strong> {m.from} → {m.to}</p>
                  <p className={`shrink-0 text-right ${waiting.has(m.id) ? "font-semibold text-wait-ink" : "text-muted"}`}>
                    {time.format(new Date(m.done_at!))}{waiting.has(m.id) && offline && <span className="block text-sm">{dicts[lang].offline.queued}</span>}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}
        <InstallHint lang={lang} />
      </main>
    </>
  );
}
