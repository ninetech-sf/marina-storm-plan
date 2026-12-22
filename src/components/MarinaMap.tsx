import type { BoardBoat, MoveRow, SlipRow } from "@/lib/board";
import { mapSize } from "@/lib/layout";
import type { MarinaPlan } from "@/lib/marinaPlan";
import { dicts, type Lang } from "@/i18n";
import { Boat, LOOK } from "./Boat";

const center = (s: SlipRow) => ({ x: s.map_x + s.map_width / 2, y: s.map_y + s.map_height / 2 });

type Props = {
  lang: Lang;
  slips: SlipRow[];
  boats: BoardBoat[];
  moves?: MoveRow[];
  label?: string;
  /** No active storm: there is no status to show yet. */
  calm?: boolean;
  selected?: string | null;
  onSelect?: (boatId: string) => void;
  /** Drawn on the marina's own plan instead of our water, land and docks. */
  plan?: MarinaPlan | null;
  /** Drawn on top, in map units. */
  children?: React.ReactNode;
};

export function MarinaMap({ lang, slips, boats, moves = [], label, calm, selected, onSelect, plan, children }: Props) {
  const t = dicts[lang];
  const docks = Map.groupBy(slips, (s) => s.code[0]);
  const dockX = new Map([...docks].map(([dock, group]) => [dock, Math.min(...group.map((s) => s.map_x)) + group[0].map_width]));
  const dockEnd = new Map([...docks].map(([dock, group]) => [dock, Math.max(...group.map((s) => s.map_y + s.map_height)) + 42]));
  const { width, height } = plan ? { width: 1000, height: plan.height } : mapSize(slips);
  // The background is drawn for 1000 × 540: land stays left, open water stays right, and both stretch down.
  const tall = height / 540;
  // The breakwater stands right before the first exposed dock.
  const exposed = slips.filter((s) => s.exposure === 3).map((s) => s.map_x);
  const sea = exposed.length ? Math.min(...exposed) - 720 : width - 700;
  const slipById = new Map(slips.map((s) => [s.id, s]));
  const boatIn = new Map(boats.map((b) => [b.slip_id, b]));
  const active = moves.filter((m) => m.status === "proposed" || m.status === "approved");
  const targets = new Set(active.map((m) => m.to_slip_id));

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full bg-water" role={onSelect ? "group" : "img"}
      aria-label={label ?? (onSelect ? t.board.mapLabel : t.landing.mapCaption)}>
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto">
          <path d="M0 0L10 5L0 10Z" className="fill-primary" />
        </marker>
      </defs>
      {plan ? <image href={`data:image/jpeg;base64,${plan.image}`} width={width} height={height} preserveAspectRatio="none" /> : <>
      <path transform={`translate(${sea} 0) scale(1 ${tall})`} d="M660 0C630 170 690 360 640 540H3000V0Z" className="fill-water-deep" />
      <path transform={`scale(1 ${tall})`} d="M0 0H640C520 30 300 24 180 52C84 78 62 170 52 280C44 380 36 470 58 540H0Z" className="fill-land stroke-land-line" strokeWidth="1.5" />
      <path transform={`translate(${sea} 0) scale(1 ${tall})`} d="M646 4C680 60 692 92 694 150M692 400C686 460 670 500 652 536" className="stroke-land-line" strokeWidth="15" strokeLinecap="round" fill="none" />
      <g className="drift stroke-paper" strokeWidth="4" strokeLinecap="round" fill="none">
        {[74, 270, 500].map((y) => <path key={y} d={`M${width - 20} ${y * tall}q-13-11-26 0t-26 0`} />)}
      </g>
      <g fontSize="17" className="fill-muted font-bold">
        <text x="204" y="94">{t.board.protectedSide}</text>
        <text x={width - 18} y="38" textAnchor="end">{t.board.openWater}</text>
      </g>

      {[...dockX].map(([dock, x]) => (
        <g key={dock}>
          <rect x={x + 1} y="108" width="14" height={dockEnd.get(dock)! - 108} rx="4" className="fill-paper stroke-primary/40" strokeWidth="1.5" />
          <text x={x + 8} y={dockEnd.get(dock)! + 24} fontSize="19" textAnchor="middle" className="fill-ink font-extrabold">{dock}</text>
        </g>
      ))}
      </>}

      {slips.map((slip) => {
        const boat = boatIn.get(slip.id);
        const { x, y } = center(slip);
        const state = calm ? "calm" : boat?.state;
        const look = boat && LOOK[state!];
        const isSelected = !!boat && selected === boat.id;
        const [w, h] = [slip.map_width, slip.map_height];
        const bowLeft = !plan && slip.map_x < dockX.get(slip.code[0])!;
        const type = Math.min(1, Math.max(0.5, h / 34));
        const thin = Math.min(1, Math.max(0.4, h / 60));
        return (
          <g key={slip.id} transform={`translate(${x} ${y})`}
            {...(boat && onSelect && {
              role: "button", tabIndex: 0, "aria-pressed": isSelected, className: "cursor-pointer",
              "aria-label": [boat.name, slip.code, ...(calm ? [] : [t.states[boat.state]])].join(", "),
              onClick: () => onSelect(boat.id),
              onKeyDown: (e: React.KeyboardEvent) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                onSelect(boat.id);
              },
            })}>
            <rect x={-w * 0.475} y={-h * 0.47} width={w * 0.95} height={h * 0.94} rx={6 * thin} transform={`rotate(${slip.map_rotation})`}
              strokeWidth={(isSelected ? 4 : 1.6) * thin} strokeDasharray={boat ? undefined : "6 5"}
              className={isSelected ? "fill-paper stroke-primary" : targets.has(slip.id) ? "fill-primary-50 stroke-primary" : look?.slip ?? "fill-paper/45 stroke-focus"} />
            {boat && (
              <g transform={`rotate(${slip.map_rotation + (bowLeft ? 180 : 0)})`}>
                <Boat state={state!} length={w * 0.9 * (boat.length_ft / slip.length_ft)} beam={h * 0.8 * (boat.beam_ft / slip.beam_ft)} />
              </g>
            )}
            <text y={6 * type} fontSize={17 * type} textAnchor="middle" strokeWidth={4.5 * type} paintOrder="stroke" strokeLinejoin="round"
              className={`font-extrabold ${look?.code ?? "fill-ink stroke-paper/60"}`}>{slip.code}</text>
          </g>
        );
      })}

      {active.map((m) => {
        const from = center(slipById.get(m.from_slip_id)!);
        const to = center(slipById.get(m.to_slip_id)!);
        // Small slips get thinner, flatter arrows, so the codes stay readable.
        const k = Math.min(1, slipById.get(m.from_slip_id)!.map_height / 60);
        const d = `M${from.x - 20 * k} ${from.y - 28 * k}Q${(from.x + to.x) / 2} ${Math.min(from.y, to.y) - 84 * k} ${to.x + 26 * k} ${to.y - 16 * k}`;
        return (
          <g key={m.id} fill="none" pointerEvents="none" strokeLinecap="round">
            <path d={d} className="stroke-paper/80" strokeWidth={4 + 4 * k} />
            <path d={d} className="stroke-primary" strokeWidth={2 + 2 * k} markerEnd="url(#arrow)"
              strokeDasharray={m.status === "proposed" ? `3 ${5 + 4 * k}` : undefined} />
          </g>
        );
      })}
      {children}
    </svg>
  );
}

/** The same shapes the map draws. */
export function MapLegend({ lang }: { lang: Lang }) {
  const t = dicts[lang];
  const slip = (cls: string, dash?: string) => <rect x="-22" y="-13" width="44" height="26" rx="4" className={cls} strokeWidth="1.5" strokeDasharray={dash} />;
  const items: [string, React.ReactNode][] = [
    ...(["ready", "in_progress", "no_response"] as const).map((s): [string, React.ReactNode] => [
      t.states[s], <>{slip(LOOK[s].slip)}<Boat state={s} length={36} beam={18} /></>,
    ]),
    [t.board.freeSlip, slip("fill-paper stroke-focus", "5 4")],
    [t.moves.proposed, <path key="p" d="M-20 0H20" className="stroke-primary" strokeWidth="4" strokeLinecap="round" strokeDasharray="3 8" />],
    [t.moves.approved, <path key="a" d="M-20 0H20" className="stroke-primary" strokeWidth="4" strokeLinecap="round" />],
  ];
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-muted">
      {items.map(([label, shape]) => (
        <li key={label} className="flex items-center gap-2">
          <svg viewBox="-24 -15 48 30" className="h-5 w-8" aria-hidden>{shape}</svg>
          {label}
        </li>
      ))}
    </ul>
  );
}
