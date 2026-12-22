"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { dicts, errorText, type Lang } from "@/i18n";
import { enterDemo, errorCode } from "@/lib/backend";

export function DemoButton({ lang }: { lang: Lang }) {
  const t = dicts[lang].landing;
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function open() {
    setBusy(true);
    setError("");
    try {
      await enterDemo();
      router.push(`/${lang}/marina`);
    } catch (e) {
      setError(errorText(lang, errorCode(e)));
      setBusy(false);
    }
  }
  return (
    <div>
      <button className="btn btn-main px-6 py-3 text-lg" onClick={open} disabled={busy}>
        {busy ? t.opening : t.cta}
      </button>
      <p className="mt-3 max-w-sm" role="status">{error || t.ctaNote}</p>
    </div>
  );
}
