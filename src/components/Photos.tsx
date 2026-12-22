"use client";

import { useCallback, useEffect, useState } from "react";
import { dicts, errorText, type Lang } from "@/i18n";
import { call, errorCode } from "@/lib/backend";
import { addPhoto, photoSrc, type Photo, type Stage } from "@/lib/photos";

const STAGES: Stage[] = ["before", "after"];
const MAX = 2;

/** Side by side, so what the storm changed is easy to see. */
function Pair({ lang, photos, children }: { lang: Lang; photos: Photo[]; children?: (stage: Stage, photos: Photo[]) => React.ReactNode }) {
  const t = dicts[lang].photos;
  const time = new Intl.DateTimeFormat(lang, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  return (
    <div className="mt-2 grid grid-cols-2 gap-3">
      {STAGES.map((stage) => {
        const mine = photos.filter((p) => p.stage === stage);
        return (
          <div key={stage}>
            <h4 className="text-sm text-muted">{t[stage]}</h4>
            {mine.map((p) => (
              <a key={p.id} href={photoSrc(p)} download={`${stage}-${p.created_at.slice(0, 10)}.jpg`} className="mt-1 block">
                {/* eslint-disable-next-line @next/next/no-img-element -- the image is data already on the page */}
                <img src={photoSrc(p)} alt={`${t[stage]}, ${time.format(new Date(p.created_at))}`} className="aspect-4/3 w-full rounded-lg border border-line object-cover" />
                <span className="text-xs text-muted">{time.format(new Date(p.created_at))}</span>
              </a>
            ))}
            {children?.(stage, mine)}
          </div>
        );
      })}
    </div>
  );
}

export function StaffPhotos({ lang, plan }: { lang: Lang; plan: string }) {
  const t = dicts[lang].photos;
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [busy, setBusy] = useState<Stage>();
  const [error, setError] = useState("");
  const load = useCallback(() => call<Photo[]>("get_boat_photos", { p_plan: plan }), [plan]);
  useEffect(() => { void load().then(setPhotos, () => setError(errorText(lang, "offline"))); }, [load, lang]);

  async function run(stage: Stage, action: () => Promise<unknown>) {
    setBusy(stage);
    setError("");
    try {
      await action();
      setPhotos(await load());
    } catch (e) {
      setError(errorText(lang, errorCode(e)));
    }
    setBusy(undefined);
  }

  return (
    <div className="mt-4 border-t border-line pt-3">
      <h3 className="font-bold">{t.title}</h3>
      <Pair lang={lang} photos={photos}>
        {(stage, mine) => (
          <>
            {mine.length < MAX && (
              <label className="choice mt-1 flex min-h-11 items-center justify-center px-2 text-center text-sm font-semibold">
                <input type="file" accept="image/*" className="sr-only" disabled={!!busy} onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void run(stage, () => addPhoto(plan, stage, file));
                }} />
                {busy === stage ? t.saving : t.add}
              </label>
            )}
            {mine.length > 0 && (
              <button className="min-h-11 text-sm font-semibold underline underline-offset-4" disabled={!!busy}
                onClick={() => run(stage, () => call("remove_boat_photo", { p_photo: mine.at(-1)!.id }))}>{t.remove}</button>
            )}
          </>
        )}
      </Pair>
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-alert-ink">{error}</p>}
    </div>
  );
}

export function OwnerPhotos({ lang, token }: { lang: Lang; token: string }) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  // The plan works without them, so a failed load only leaves this section out.
  useEffect(() => { void call<Photo[]>("get_owner_photos", { p_token: token }).then(setPhotos, () => {}); }, [token]);
  if (!photos.length) return null;
  return (
    <section className="mt-9">
      <h2 className="text-2xl font-bold">{dicts[lang].photos.title}</h2>
      <p className="mt-1 text-muted">{dicts[lang].photos.ownerText}</p>
      <Pair lang={lang} photos={photos} />
    </section>
  );
}
