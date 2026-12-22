"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { Lang } from "@/i18n";
import { currentUser } from "@/lib/backend";

/** Google and other providers come back to the home page with a one-time code. The client trades it for a session. */
export function AuthReturn({ lang }: { lang: Lang }) {
  const router = useRouter();
  useEffect(() => {
    if (!new URLSearchParams(location.search).has("amplifygen3_code")) return;
    void currentUser().finally(() => router.replace(`/${lang}/start`));
  }, [lang, router]);
  return null;
}
