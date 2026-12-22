import { countStates, type BoardBoat, type BoatState } from "@/lib/board";
import { dicts, type Lang } from "@/i18n";

const CELLS: [BoatState, string, string][] = [
  ["ready", "bg-primary-50 text-primary", "M5 12.5 10 17l9-10"],
  ["in_progress", "bg-wait-50 text-wait-ink", "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm0 4v4l3 2"],
  ["no_response", "bg-alert-50 text-alert-ink", "M12 5v9m0 4h.01"],
  ["departed", "bg-mist text-muted", "M5 12h14m-5-5 5 5-5 5"],
];

export function Stats({ lang, boats }: { lang: Lang; boats: BoardBoat[] }) {
  const t = dicts[lang];
  const counts = countStates(boats);
  return (
    <section aria-label={t.board.readyOf(counts.ready + counts.departed, boats.length)}
      className="panel grid grid-cols-2 gap-px overflow-hidden bg-line lg:grid-cols-4">
      {CELLS.map(([state, tone, icon]) => (
        <div key={state} className="bg-paper px-4 py-3 sm:px-5">
          <p className="flex items-center gap-2 text-sm font-semibold text-muted">
            <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${tone}`}>
              <svg viewBox="0 0 24 24" className="size-4.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={icon} /></svg>
            </span>
            {t.states[state]}
          </p>
          <p className="mt-1 text-3xl font-extrabold tracking-tight tabular-nums">
            {counts[state]}<span className="text-base font-semibold text-muted"> / {boats.length}</span>
          </p>
        </div>
      ))}
    </section>
  );
}
