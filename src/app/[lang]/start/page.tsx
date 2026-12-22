import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Start } from "@/components/start/Start";
import { dicts, isLang } from "@/i18n";

// Prerendering every page in every language makes a routing rule longer than the edge accepts.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/start">): Promise<Metadata> {
  const { lang } = await params;
  return isLang(lang) ? { title: dicts[lang].start.title } : {};
}

export default async function StartPage({ params }: PageProps<"/[lang]/start">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return <Start lang={lang} />;
}
