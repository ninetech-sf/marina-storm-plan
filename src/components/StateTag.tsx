import type { BoatState } from "@/lib/board";
import { dicts, type Lang } from "@/i18n";

const STYLE: Record<BoatState, [string, string]> = {
  no_response: ["bg-alert-50 text-alert-ink", "!"],
  in_progress: ["bg-wait-50 text-wait-ink", "…"],
  ready: ["bg-side text-paper", "✓"],
  departed: ["bg-mist text-muted", "→"],
};

export function StateTag({ lang, state }: { lang: Lang; state: BoatState }) {
  const [color, icon] = STYLE[state];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-0.5 text-sm font-semibold ${color}`}>
      <span aria-hidden>{icon}</span>
      {dicts[lang].states[state]}
    </span>
  );
}
