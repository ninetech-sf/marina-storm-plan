"use client";

import { useRef, useState } from "react";
import { dicts, errorText, type Lang } from "@/i18n";
import { call, errorCode } from "@/lib/backend";
import { OwnerPhotos } from "./Photos";
import type { PlanStatus } from "@/lib/board";

type Decision = "stay" | "leave";
export type OwnerPlanData = {
  marina_name: string; timezone: string; storm_name: string; arrives_at: string; storm_status: "active" | "closed";
  boat_name: string; slip_code: string | null; response: Decision | null; status: PlanStatus;
  done: string[]; tasks: string[] | null; task_options: Record<Decision, string[]>;
  signed_name: string | null; departed_at: string | null;
};

export function OwnerPlan({ lang, token, initial }: { lang: Lang; token: string; initial: OwnerPlanData }) {
  const t = dicts[lang].owner;
  const [plan, setPlan] = useState(initial);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const saved = useRef(initial);
  const queue = useRef(Promise.resolve());
  const pending = useRef(0);

  const locked = plan.storm_status === "closed" || !!plan.departed_at;
  const left = plan.tasks ? plan.tasks.length - plan.done.length : 0;

  /** Shows the change at once and saves in order, so quick taps on a slow phone never overwrite each other. */
  function save(next: { response: Decision; done: string[]; signedName?: string }) {
    const sameDecision = next.response === plan.response;
    setPlan({
      ...plan, response: next.response, done: next.done, tasks: plan.task_options[next.response],
      signed_name: sameDecision ? plan.signed_name : null, status: "in_progress",
    });
    setSaving("saving");
    setError("");
    pending.current++;
    queue.current = queue.current.then(async () => {
      try {
        saved.current = await call<OwnerPlanData>("submit_owner_plan", {
          p_token: token, p_response: next.response, p_done: next.done, p_signed_name: next.signedName ?? null,
        });
        if (--pending.current === 0) {
          setPlan(saved.current);
          setSaving("saved");
        }
      } catch (e) {
        pending.current--;
        const code = errorCode(e);
        setPlan(saved.current);
        setSaving("idle");
        setError(code === "offline" ? t.saveError : errorText(lang, code));
      }
    });
  }

  const when = new Intl.DateTimeFormat(lang, {
    weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: plan.timezone,
  }).format(new Date(plan.arrives_at));

  return (
    <>
      <div className="bg-side text-paper">
        <div className="mx-auto max-w-xl px-4 pt-3 pb-7">
          <p className="font-semibold">{plan.marina_name}{plan.slip_code && `, ${dicts[lang].boat.slip} ${plan.slip_code}`}</p>
          <h1 className="display mt-2 text-4xl">{t.greeting(plan.boat_name)}</h1>
          <p className="mt-4 text-lg"><strong>{plan.storm_name}</strong><br />{dicts[lang].board.arrives}: {when}</p>
        </div>
      </div>
      <main className="mx-auto max-w-xl px-4 pt-7 pb-28">
        {locked ? (
          <p className="rounded-xl bg-mist p-4 text-lg font-semibold">{plan.departed_at ? t.departed : t.closed}</p>
        ) : (
          <fieldset>
            <legend className="text-2xl font-bold">{t.question}</legend>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {(["stay", "leave"] as const).map((d) => (
                <label key={d} className="choice block p-4">
                  <input type="radio" name="decision" className="sr-only" checked={plan.response === d}
                    onChange={() => save({ response: d, done: [] })} />
                  <span className="block text-lg font-bold">{t[d]}</span>
                  <span className="mt-1 block">{t[`${d}Hint`]}</span>
                </label>
              ))}
            </div>
            {plan.signed_name && <p className="mt-3 text-muted">{t.resign}</p>}
          </fieldset>
        )}

        {plan.response && plan.tasks && (
          <>
            <h2 className="mt-9 text-2xl font-bold">{t.checklist}</h2>
            <ul className="mt-3">
              {plan.tasks.map((task) => {
                const [title, hint] = dicts[lang].tasks[task];
                const checked = plan.done.includes(task);
                return (
                  <li key={task} className="border-t border-line">
                    <label className="flex cursor-pointer gap-4 py-4">
                      <input type="checkbox" className="mt-0.5 size-7 shrink-0 accent-primary" checked={checked} disabled={locked}
                        onChange={() => save({
                          response: plan.response!,
                          done: checked ? plan.done.filter((x) => x !== task) : [...plan.done, task],
                        })} />
                      <span>
                        <span className="block text-lg font-semibold">{title}</span>
                        <span className="text-muted">{hint}</span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
            <h2 className="mt-9 text-2xl font-bold">{t.signTitle}</h2>
            {plan.signed_name ? (
              <p className="mt-3 rounded-xl bg-primary-50 p-4 text-lg font-semibold text-primary-hover">✓ {t.signed(plan.signed_name)}</p>
            ) : !locked && (
              <form className="mt-2" onSubmit={(e) => {
                e.preventDefault();
                save({ response: plan.response!, done: plan.done, signedName: name });
              }}>
                <p className="text-muted">{t.signText}</p>
                <label className="mt-4 block font-semibold" htmlFor="signature">{t.name}</label>
                <div className="mt-1 flex gap-2">
                  <input id="signature" required maxLength={120} pattern=".*\S.*" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)}
                    className="field min-w-0 flex-1 text-lg" />
                  <button className="btn btn-main">{t.sign}</button>
                </div>
              </form>
            )}
          </>
        )}
        <OwnerPhotos lang={lang} token={token} />
      </main>
      {!locked && (plan.response || error) && (
        <div className={`fixed inset-x-0 bottom-0 ${error ? "bg-alert-ink text-paper" : plan.status === "ready" ? "bg-primary text-paper" : "bg-side text-paper"}`}>
          <div className="mx-auto flex max-w-xl items-center justify-between gap-4 px-4 py-4" role="status">
            {error ? <strong>{error}</strong> : (
              <>
                <span>
                  <strong className="block">{plan.status === "ready" ? t.readyTitle : left ? t.pending(left) : t.needSign}</strong>
                  {plan.status === "ready" && t.readyText}
                </span>
                <span>{saving === "saving" ? t.saving : saving === "saved" ? t.saved : ""}</span>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
