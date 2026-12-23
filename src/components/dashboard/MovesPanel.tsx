"use client";

import type { Board } from "@/lib/useBoard";
import { plannerInput, type MoveRow } from "@/lib/board";
import { planRelocation } from "@/lib/relocation";
import { dicts, type Lang } from "@/i18n";
import { CrewLink } from "./CrewLink";
import { WorkTime } from "./WorkTime";

type Actions = {
  suggest: () => void;
  decide: (moves: MoveRow[], approve: boolean) => void;
  complete: (moveId: string) => void;
  setCrewLink: (on: boolean) => void;
  refresh: () => void;
};

export function MovesPanel({ lang, board, busy, suggested, actions }: {
  lang: Lang; board: Board; busy: boolean; suggested: boolean; actions: Actions;
}) {
  const t = dicts[lang].moves;
  const boats = new Map(board.boats.map((b) => [b.id, b]));
  const code = new Map(board.slips.map((s) => [s.id, s.code]));
  const by = (status: MoveRow["status"]) => board.moves.filter((m) => m.status === status);
  const [proposed, approved, done] = [by("proposed"), by("approved"), by("done")];

  const { slips, boats: planned } = plannerInput(board.slips, board.boats, board.moves);
  const { unplaced } = planRelocation(slips, planned);
  const started = suggested || proposed.length + approved.length + done.length > 0;

  const time = new Intl.DateTimeFormat(lang, { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: board.marina.timezone });

  const row = (m: MoveRow, buttons?: React.ReactNode) => (
    <li key={m.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-line py-3">
      <p>
        <span className="font-semibold">{boats.get(m.boat_id)?.name}</span>
        <span className="block text-muted">{code.get(m.from_slip_id)} → <strong className="text-ink">{code.get(m.to_slip_id)}</strong></span>
        {m.done_at && <span className="block text-sm text-muted">{[m.done_by, time.format(new Date(m.done_at))].filter(Boolean).join(", ")}</span>}
      </p>
      {buttons && <div className="flex gap-2">{buttons}</div>}
    </li>
  );

  return (
    <section className="panel p-4 sm:p-5">
      <h2 className="text-xl font-bold">{t.title}</h2>
      {!started && <p className="mt-1 text-muted">{t.intro}</p>}
      <button className={`btn mt-3 w-full ${started ? "" : "btn-main"}`} disabled={busy} onClick={actions.suggest}>
        {started ? t.refresh : t.suggest}
      </button>
      {suggested && !proposed.length && !approved.length && <p className="mt-3">{t.none}</p>}

      {proposed.length + approved.length > 0 && board.storm && (
        <WorkTime lang={lang} moves={proposed.length + approved.length} arrivesAt={board.storm.arrives_at} now={board.loadedAt} timezone={board.marina.timezone} />
      )}
      {approved.length > 0 && <button className="btn mt-3 w-full" onClick={() => print()}>{dicts[lang].work.print}</button>}
      {(approved.length > 0 || board.marina.crew_token) && <CrewLink lang={lang} marina={board.marina} busy={busy} onSet={actions.setCrewLink} onWatch={actions.refresh} />}

      {proposed.length > 0 && (
        <>
          <div className="mt-5 flex items-center justify-between gap-3 pb-2">
            <h3 className="font-bold">{t.proposed}</h3>
            {proposed.length > 1 && (
              <button className="btn btn-main" disabled={busy} onClick={() => actions.decide(proposed, true)}>
                {t.approveAll(proposed.length)}
              </button>
            )}
          </div>
          <ul>
            {proposed.map((m) => row(m, (
              <>
                <button className="btn" disabled={busy} onClick={() => actions.decide([m], false)}>{t.reject}</button>
                <button className="btn" disabled={busy} onClick={() => actions.decide([m], true)}>{t.approve}</button>
              </>
            )))}
          </ul>
        </>
      )}
      {approved.length > 0 && (
        <>
          <h3 className="mt-5 pb-2 font-bold">{t.approved}</h3>
          <ul>{approved.map((m) => row(m, (
            <button className="btn" disabled={busy} onClick={() => actions.complete(m.id)}>{t.markDone}</button>
          )))}</ul>
        </>
      )}
      {done.length > 0 && (
        <>
          <h3 className="mt-5 pb-2 font-bold">{t.done}</h3>
          <ul>{done.map((m) => row(m))}</ul>
        </>
      )}
      {started && unplaced.length > 0 && (
        <div className="mt-5 rounded-xl bg-alert-50 p-4">
          <h3 className="font-bold">{t.unplacedTitle}</h3>
          <ul className="mt-2 space-y-2">
            {unplaced.map((u) => (
              <li key={u.boatId}><strong>{boats.get(u.boatId)?.name}</strong>: {t[u.reason]}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
