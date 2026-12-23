"use client";

import { useEffect, useState } from "react";
import { encode } from "uqr";
import { dicts, type Lang } from "@/i18n";

const WATCH_MS = 3000;

/** A code to open `path` on a phone. While it shows, the board asks for news often, so the answer appears at once. */
export function QrButton({ lang, path, open = false, onWatch }: { lang: Lang; path: string; open?: boolean; onWatch: () => void }) {
  const t = dicts[lang].qr;
  const [shown, setShown] = useState(open);
  useEffect(() => {
    if (!shown) return;
    const timer = setInterval(() => { if (document.visibilityState === "visible") onWatch(); }, WATCH_MS);
    return () => clearInterval(timer);
  }, [shown, onWatch]);
  return (
    <>
      <button className="btn" aria-expanded={shown} onClick={() => setShown(!shown)}>{shown ? t.hide : t.show}</button>
      {shown && (
        <div className="basis-full rounded-xl bg-mist p-3 text-center">
          <Code text={location.origin + path} label={t.show} />
          <p className="mt-2 text-sm">{t.scan}</p>
        </div>
      )}
    </>
  );
}

function Code({ text, label }: { text: string; label: string }) {
  const { size, data } = encode(text, { ecc: "M", border: 3 });
  const d = data.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ""))).join("");
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className="mx-auto w-full max-w-52 rounded-lg">
      <path className="fill-paper" d={`M0 0h${size}v${size}H0z`} />
      <path className="fill-ink" d={d} />
    </svg>
  );
}
