import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Dashboard } from "@/components/dashboard/Dashboard";
import { dicts, isLang } from "@/i18n";

// Prerendering every page in every language makes a routing rule longer than the edge accepts.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/marina">): Promise<Metadata> {
  const { lang } = await params;
  return isLang(lang) ? { title: dicts[lang].board.title } : {};
}

export default async function MarinaPage({ params }: PageProps<"/[lang]/marina">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return <Dashboard lang={lang} />;
}
