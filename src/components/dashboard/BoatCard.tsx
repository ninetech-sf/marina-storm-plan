"use client";

import { useState } from "react";
import { whatsappLink, type BoardBoat } from "@/lib/board";
import { dicts, type Lang } from "@/i18n";
import { StaffPhotos } from "../Photos";
import { StateTag } from "../StateTag";

export function BoatCard({ lang, boat, busy, share, onDepart, onRemove, onClose }: {
  lang: Lang; boat: BoardBoat; busy: boolean;
  /** Names for the message to the owner. */
  share?: { marina: string; storm: string };
  onDepart: (planId: string) => void; onRemove?: () => void; onClose: () => void;
}) {
  const t = dicts[lang].boat;
  const [copied, setCopied] = useState(false);
  const plan = boat.plan;
  const path = plan && `/${boat.owner_lang}/p/${plan.token}`;
  const facts = [
    [t.slip, boat.slip ? `${boat.slip.code}, ${dicts[lang].exposure[boat.slip.exposure].toLowerCase()}` : "-"],
    [t.size, `${boat.length_ft} × ${boat.beam_ft} × ${boat.draft_ft} ft`],
    [t.owner, boat.owner_name],
    ...(plan ? [[t.decision, plan.response ? t[plan.response] : t.undecided]] : []),
  ];
  return (
    <section className="panel max-h-full overflow-y-auto p-4 sm:shadow-float" aria-label={boat.name}>
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-xl font-bold">{boat.name}</h2>
        {plan && <StateTag lang={lang} state={boat.state} />}
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      {plan?.signed_name && <p className="mt-3 text-sm">{t.signed(plan.signed_name)}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {path && (
          <>
            {share && boat.owner_phone && (
              <a className="btn btn-main" target="_blank" rel="noreferrer" href={whatsappLink(boat.owner_phone,
                dicts[boat.owner_lang].share.message(boat.name, share.marina, share.storm, location.origin + path))}>
                {dicts[lang].share.whatsapp}
              </a>
            )}
            <a className="btn" href={path} target="_blank" rel="noreferrer">{t.openPage}</a>
            <button className="btn" onClick={async () => {
              await navigator.clipboard.writeText(location.origin + path);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}>
              {copied ? t.copied : t.copyLink}
            </button>
          </>
        )}
        {plan?.response === "leave" && !plan.departed_at && (
          <button className="btn btn-main" disabled={busy} onClick={() => onDepart(plan.id)}>{t.depart}</button>
        )}
        {onRemove && <button className="btn text-alert-ink" disabled={busy} onClick={onRemove}>{dicts[lang].fleet.remove}</button>}
        <button className="btn" onClick={onClose}>{t.close}</button>
      </div>
      {plan && !plan.departed_at && <StaffPhotos lang={lang} plan={plan.id} />}
    </section>
  );
}
