import { dicts, type Lang } from "@/i18n";
import { callOrder } from "@/lib/board";
import type { Board } from "@/lib/useBoard";

/** Paper copy for when power and internet go out. Hidden on screen; it is all that prints. */
export function RunSheet({ lang, board }: { lang: Lang; board: Board }) {
  const t = dicts[lang];
  const { marina, storm, slips, boats, moves } = board;
  if (!storm) return null;
  const code = new Map(slips.map((s) => [s.id, s]));
  const boatOf = new Map(boats.map((b) => [b.id, b]));
  const todo = moves.filter((m) => m.status === "approved")
    .sort((a, b) => code.get(b.from_slip_id)!.exposure - code.get(a.from_slip_id)!.exposure || boatOf.get(b.boat_id)!.length_ft - boatOf.get(a.boat_id)!.length_ft);
  const when = (at: string | number) => new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeStyle: "short", timeZone: marina.timezone }).format(new Date(at));
  return (
    <div className="run-sheet">
      <h1>{storm.name}</h1>
      <p>{marina.name}. {t.board.arrives}: {when(storm.arrives_at)}. {t.sheet.printed}: {when(board.loadedAt)}</p>
      <h2>{t.sheet.moves} ({todo.length})</h2>
      <table>
        <thead><tr><th>{t.sheet.done}</th><th>{t.sheet.boat}</th><th>{t.sheet.from}</th><th>{t.sheet.to}</th><th>{t.boat.size}</th><th>{t.boat.owner}</th></tr></thead>
        <tbody>
          {todo.map((m) => {
            const b = boatOf.get(m.boat_id)!;
            return (
              <tr key={m.id}><td>☐</td><td>{b.name}</td><td>{code.get(m.from_slip_id)!.code}</td><td><strong>{code.get(m.to_slip_id)!.code}</strong></td>
                <td>{b.length_ft} × {b.beam_ft} × {b.draft_ft} ft</td><td>{b.owner_name}, {b.owner_phone}</td></tr>
            );
          })}
        </tbody>
      </table>
      <h2>{t.calls.title}</h2>
      <table>
        <thead><tr><th>{t.sheet.done}</th><th>{t.sheet.boat}</th><th>{t.boat.slip}</th><th>{t.sheet.state}</th><th>{t.boat.owner}</th></tr></thead>
        <tbody>
          {callOrder(boats).map((b) => (
            <tr key={b.id}><td>☐</td><td>{b.name}</td><td>{b.slip?.code}</td><td>{t.states[b.state]}</td><td>{b.owner_name}, {b.owner_phone}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
