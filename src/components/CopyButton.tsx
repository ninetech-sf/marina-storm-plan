"use client";

import { useState } from "react";
import { dicts, type Lang } from "@/i18n";

export function CopyButton({ lang, path }: { lang: Lang; path: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button className="btn" onClick={async () => {
      await navigator.clipboard.writeText(location.origin + path);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }}>
      {copied ? dicts[lang].boat.copied : dicts[lang].boat.copyLink}
    </button>
  );
}
