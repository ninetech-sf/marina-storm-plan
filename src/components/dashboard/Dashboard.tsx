"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { dicts, errorText, type Lang } from "@/i18n";
import { backend, call, enterDemo, errorCode } from "@/lib/backend";
import { plannerInput, timeLeft, type MoveRow } from "@/lib/board";
import { planRelocation } from "@/lib/relocation";
import { demoReplies } from "@/lib/simulate";
import { useBoard, type Board } from "@/lib/useBoard";
import { Header } from "../Header";
import { mapSize } from "@/lib/layout";
import { MapLegend, MarinaMap } from "../MarinaMap";
import { BoatCard } from "./BoatCard";
import { CallList } from "./CallList";
import { Fleet } from "./Fleet";
import { MovesPanel } from "./MovesPanel";
import { Stats } from "./Stats";
import { StormForm } from "./StormForm";

export function Dashboard({ lang }: { lang: Lang }) {
  const t = dicts[lang].board;
  const { board, error: loadError, refresh } = useBoard();
  const [selected, setSelected] = useState<string | null>(null);
  const [suggested, setSuggested] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  const map = useRef<HTMLElement>(null);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    let ok = true;
    try {
      await action();
    } catch (e) {
      ok = false;
      setError(errorText(lang, errorCode(e)));
    }
    await refresh();
    setBusy(false);
    return ok;
  }

  const restart = () => run(async () => {
    await enterDemo(true);
    setSelected(null);
    setSuggested(false);
  });

  if (!board) {
    return (
      <>
        <Header lang={lang} dark />
        <main className="mx-auto max-w-xl px-4 py-20 text-center">
          <p className="text-lg" role="status">
            {loadError ? errorText(lang, loadError) : board === null ? t.noSession : t.loading}
          </p>
          {board === null && <p className="mt-5 flex flex-wrap justify-center gap-2">
            <Link className="btn btn-main" href={`/${lang}`}>{t.backHome}</Link>
            <Link className="btn" href={`/${lang}/start`}>{dicts[lang].start.signIn}</Link>
          </p>}
        </main>
      </>
    );
  }

  const { marina, slips, boats, moves, storm } = board;
  const own = marina.owner_id !== null;
  const { width } = mapSize(slips);
  const boat = boats.find((b) => b.id === selected);
  const message = error || (loadError && errorText(lang, loadError));

  return (
    <div className="min-h-dvh bg-mist">
      <Header lang={lang} dark>
        <button className="btn border-side-ink/40 bg-transparent hover:bg-primary" disabled={busy}
          onClick={own ? async () => { await backend().auth.signOut(); router.push(`/${lang}`); } : restart}>
          {own ? dicts[lang].start.signOut : t.newDemo}
        </button>
      </Header>
      <main className="mx-auto max-w-[1480px] px-4 pb-12 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3 py-4">
          <div>
            <p className="text-muted">{marina.name}{!own && `, ${t.demoBadge.toLowerCase()}`}</p>
            <h1 className="display text-3xl sm:text-4xl">{storm?.name ?? t.title}</h1>
          </div>
          {storm && <Arrival lang={lang} board={board} storm={storm} />}
        </div>
        {storm && <Stats lang={lang} boats={boats} />}
        {message && <p role="alert" className="mt-4 rounded-xl bg-alert-50 p-3 font-semibold text-alert-ink">{message}</p>}

        <div className="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
          <section ref={map} className="panel min-w-0 scroll-mt-4 overflow-hidden">
            <div className="relative">
              <div className="overflow-x-auto">
                <div style={{ minWidth: width * 0.62 }}>
                  <MarinaMap lang={lang} slips={slips} boats={boats} moves={moves} calm={!storm} selected={selected} onSelect={setSelected} />
                </div>
              </div>
              {boat && (
                // Floats on the side that does not cover the selected boat.
                <div className={`max-sm:p-3 sm:absolute sm:inset-y-3 sm:w-[340px] ${(boat.slip?.map_x ?? 0) > width / 2 ? "sm:left-3" : "sm:right-3"} pointer-events-none *:pointer-events-auto`}>
                  <BoatCard key={boat.id} lang={lang} boat={boat} busy={busy} onClose={() => setSelected(null)}
                    share={own && storm ? { marina: marina.name, storm: storm.name } : undefined}
                    onRemove={own ? () => { if (confirm(dicts[lang].fleet.removeConfirm(boat.name))) void run(() => call("remove_boat", { p_boat: boat.id })); } : undefined}
                    onDepart={(plan) => run(() => call("mark_departed", { p_plan: plan }))} />
                </div>
              )}
            </div>
            {storm && <div className="border-t border-line px-4 py-3"><MapLegend lang={lang} /></div>}
          </section>
          <div className={`space-y-5 xl:col-start-2 xl:row-span-2 xl:row-start-1 ${storm ? "" : "max-xl:order-first"}`}>
            {!storm && boats.length > 0 && (
              <StormForm lang={lang} example={!own} busy={busy} onActivate={(name, at) => run(async () => {
                setSuggested(false);
                await call("activate_storm", { p_marina: marina.id, p_name: name, p_arrives_at: at });
              })} />
            )}
            {storm && (
              <>
                {!own && demoReplies(boats).length > 0 && boats.every((b) => b.state === "no_response") && (
                  <section className="rounded-2xl bg-water p-4 sm:p-5">
                    <button className="btn btn-main w-full" disabled={busy} onClick={() => run(() => simulate(board))}>{t.simulate}</button>
                    <p className="mt-2">{t.simulateNote}</p>
                  </section>
                )}
                <MovesPanel lang={lang} board={board} busy={busy} suggested={suggested} actions={{
                  suggest: () => run(async () => {
                    const input = plannerInput(slips, boats, moves);
                    const plan = planRelocation(input.slips, input.boats);
                    await call("propose_moves", {
                      p_storm: storm.id,
                      p_moves: plan.moves.map((m) => ({ boat_id: m.boatId, to_slip_id: m.toSlipId })),
                    });
                    setSuggested(true);
                  }),
                  decide: (list: MoveRow[], approve) => run(async () => {
                    for (const m of list) await call("decide_move", { p_move: m.id, p_approve: approve });
                  }),
                  complete: (id) => run(() => call("complete_move", { p_move: id })),
                }} />
                <button className="btn w-full" disabled={busy} onClick={() => {
                  if (confirm(t.closeConfirm)) void run(() => call("close_storm", { p_storm: storm.id }));
                }}>{t.close}</button>
              </>
            )}
            {own && <Fleet lang={lang} board={board} busy={busy} run={run} onDeleted={() => router.replace(`/${lang}/start`)} />}
          </div>
          {storm && (
            <CallList lang={lang} boats={boats} onSelect={(id) => {
              setSelected(id);
              map.current?.scrollIntoView({ block: "start" });
            }} />
          )}
        </div>
      </main>
    </div>
  );
}

/** Uses the same function as the owner page, so the demo exercises the real path. */
async function simulate(board: Board) {
  await Promise.all(demoReplies(board.boats).map(async (r) => {
    const args = { p_token: r.token, p_response: r.response, p_signed_name: r.signed ? r.name : null };
    const { tasks } = await call<{ tasks: string[] }>("submit_owner_plan", { ...args, p_done: [] });
    await call("submit_owner_plan", { ...args, p_done: r.done === "all" ? tasks : tasks.slice(0, 3) });
  }));
}

function Arrival({ lang, board, storm }: { lang: Lang; board: Board; storm: NonNullable<Board["storm"]> }) {
  const t = dicts[lang].board;
  const left = timeLeft(storm.arrives_at, board.loadedAt);
  const when = new Intl.DateTimeFormat(lang, {
    weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: board.marina.timezone,
  }).format(new Date(storm.arrives_at));
  return (
    <p className="sm:text-right">
      <span className="block text-2xl font-extrabold">{left ? t.timeLeft(left.days, left.hours) : t.arrived}</span>
      <span className="text-muted">{t.arrives}: {when}</span>
    </p>
  );
}
