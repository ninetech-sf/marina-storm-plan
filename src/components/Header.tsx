"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { dicts, LANG_NAMES, LANGS, type Lang } from "@/i18n";

export function Header({ lang, dark, children }: { lang: Lang; dark?: boolean; children?: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  return (
    <header className={`flex items-center justify-between gap-2 px-3 py-2 sm:px-6 ${dark ? "bg-side text-paper" : ""}`}>
      <Link href={`/${lang}`} className="flex min-h-11 items-center gap-2 text-xl font-extrabold tracking-tight">
        <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
          <rect width="32" height="32" rx="8" className="fill-primary" />
          <path d="M10 7v18M22 7v18M10 16h12" className="stroke-paper" strokeWidth="4.5" strokeLinecap="round" />
        </svg>
        <span className={children ? "max-[440px]:sr-only" : ""}>Holdfast</span>
      </Link>
      <div className="flex items-center gap-1 whitespace-nowrap max-sm:text-sm sm:gap-2 max-sm:[&_.btn]:px-2">
        {children}
        <select aria-label={dicts[lang].language} value={lang} onChange={(e) => router.push(path.replace(/^\/[a-z]{2}/, `/${e.target.value}`))}
          className={`min-h-11 rounded-lg border bg-transparent px-1.5 sm:px-2 font-semibold ${dark ? "border-side-ink/40 *:text-ink" : "border-line"}`}>
          {LANGS.map((l) => <option key={l} value={l} lang={l}>{LANG_NAMES[l]}</option>)}
        </select>
      </div>
    </header>
  );
}
