import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { History } from "@/components/History";
import { dicts, isLang } from "@/i18n";

// Prerendering every page in every language makes a routing rule longer than the edge accepts.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/history">): Promise<Metadata> {
  const { lang } = await params;
  return isLang(lang) ? { title: dicts[lang].history.title } : {};
}

export default async function HistoryPage({ params }: PageProps<"/[lang]/history">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return <History lang={lang} />;
}
