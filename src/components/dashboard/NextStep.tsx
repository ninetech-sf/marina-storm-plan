import { dicts, type Lang } from "@/i18n";
import type { MoveRow } from "@/lib/board";

type Kind = "simulate" | "suggest" | "approve" | "move";

/** The one thing to do now. Null when the plan only needs watching. */
function nextStep(silentDemo: boolean, suggested: boolean, moves: MoveRow[]): Kind | null {
  const has = (status: MoveRow["status"]) => moves.some((m) => m.status === status);
  if (silentDemo) return "simulate";
  if (has("proposed")) return "approve";
  if (has("approved")) return "move";
  return suggested || has("done") ? null : "suggest";
}

export function NextStep({ lang, busy, silentDemo, suggested, moves, onRun }: {
  lang: Lang; busy: boolean; silentDemo: boolean; suggested: boolean; moves: MoveRow[]; onRun: (kind: Kind) => void;
}) {
  const t = dicts[lang].next;
  const kind = nextStep(silentDemo, suggested, moves);
  if (!kind) return null;
  const count = (status: MoveRow["status"]) => moves.filter((m) => m.status === status).length;
  const [text, label] = {
    simulate: [t.simulateText, t.simulate],
    suggest: [t.suggestText, dicts[lang].moves.suggest],
    approve: [t.approveText(count("proposed")), dicts[lang].moves.approveAll(count("proposed"))],
    move: [t.moveText(count("approved")), t.seeMoves],
  }[kind];
  return (
    <section className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-2xl bg-water px-4 py-3 sm:px-5" aria-label={t.title}>
      <p><strong>{t.title}</strong> {text}</p>
      <button className="btn btn-main max-sm:w-full" disabled={busy} onClick={() => onRun(kind)}>{label}</button>
    </section>
  );
}
