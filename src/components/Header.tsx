"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { dicts, type Lang } from "@/i18n";

export function Header({ lang, dark, children }: { lang: Lang; dark?: boolean; children?: ReactNode }) {
  const other = lang === "en" ? "es" : "en";
  const path = usePathname();
  return (
    <header className={`flex items-center justify-between gap-3 px-4 py-2 sm:px-6 ${dark ? "bg-side text-paper" : ""}`}>
      <Link href={`/${lang}`} className="flex min-h-11 items-center gap-2 text-xl font-extrabold tracking-tight">
        <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
          <rect width="32" height="32" rx="8" className="fill-primary" />
          <path d="M10 7v18M22 7v18M10 16h12" className="stroke-paper" strokeWidth="4.5" strokeLinecap="round" />
        </svg>
        Holdfast
      </Link>
      <div className="flex items-center gap-2">
        {children}
        <Link href={path.replace(/^\/(en|es)/, `/${other}`)} hrefLang={other} lang={other}
          className="flex min-h-11 items-center px-2 font-semibold underline underline-offset-4">
          {dicts[lang].switchLang}
        </Link>
      </div>
    </header>
  );
}
