"use client";

import { useState } from "react";
import { dicts, errorText, type Lang } from "@/i18n";
import { call } from "@/lib/backend";
import { mergeAnswer, showAnswer, type Answer, type OwnerPlanData } from "@/lib/ownerPlan";
import { useOutbox } from "@/lib/useOutbox";
import { OwnerPhotos } from "./Photos";

export function OwnerPlan({ lang, token, initial }: { lang: Lang; token: string; initial: OwnerPlanData }) {
  const t = dicts[lang].owner;
  const [name, setName] = useState("");
  const { plan: saved, ops, status, stored, refused, add } = useOutbox<OwnerPlanData, Answer>({
    key: `holdfast-plan-${token}`, initial,
    load: () => call("get_owner_plan", { p_token: token }),
    send: (answer) => call("submit_owner_plan", {
      p_token: token, p_response: answer.response, p_done: answer.done, p_signed_name: answer.signedName ?? null,
    }),
  });
  const plan = showAnswer(saved, ops.at(-1));
  const save = (answer: Answer) => void add((waiting) => [mergeAnswer(waiting.at(-1), answer)]);

  const waiting = status === "waiting";
  const error = refused ? (refused.code === "NOT_FOUND" ? t.invalidTitle : errorText(lang, refused.code)) : waiting && !stored ? dicts[lang].errors.offline : "";
  const locked = plan.storm_status === "closed" || !!plan.departed_at;
  const left = plan.tasks ? plan.tasks.length - plan.done.length : 0;

  const when = new Intl.DateTimeFormat(lang, {
    weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: plan.timezone,
  }).format(new Date(plan.arrives_at));

  const signForm = (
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
  );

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
              <>
                <p className="mt-3 rounded-xl bg-primary-50 p-4 text-lg font-semibold text-primary-hover">✓ {t.signed(plan.signed_name)}</p>
                {plan.recorded_by_marina && (
                  <>
                    <p className="mt-3">{t.byMarina}</p>
                    {!locked && <details className="mt-1"><summary className="cursor-pointer py-3 font-semibold">{t.signMyself}</summary>{signForm}</details>}
                  </>
                )}
              </>
            ) : !locked && (
              signForm
            )}
          </>
        )}
        <OwnerPhotos lang={lang} token={token} />
      </main>
      {!locked && (plan.response || error) && (
        <div className={`fixed inset-x-0 bottom-0 ${error ? "bg-alert-ink text-paper" : plan.status === "ready" ? "bg-primary text-paper" : "bg-side text-paper"}`}>
          <div className="mx-auto flex max-w-xl items-center justify-between gap-4 px-4 py-4" role="status">
            {error || waiting ? <strong>{error || dicts[lang].offline.waiting}</strong> : (
              <>
                <span>
                  <strong className="block">{plan.status === "ready" ? t.readyTitle : left ? t.pending(left) : t.needSign}</strong>
                  {plan.status === "ready" && t.readyText}
                </span>
                <span>{status === "sending" ? t.saving : status === "saved" ? t.saved : ""}</span>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
