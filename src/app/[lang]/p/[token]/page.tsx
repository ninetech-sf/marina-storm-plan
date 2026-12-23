import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { Header } from "@/components/Header";
import { OwnerPlan } from "@/components/OwnerPlan";
import { dicts, isLang } from "@/i18n";
import type { OwnerPlanData } from "@/lib/ownerPlan";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/p/[token]">): Promise<Metadata> {
  const { lang } = await params;
  return { title: isLang(lang) ? dicts[lang].owner.title : undefined, robots: { index: false, follow: false } };
}

export default async function OwnerPage({ params }: PageProps<"/[lang]/p/[token]">) {
  const { lang, token } = await params;
  if (!isLang(lang)) notFound();
  const t = dicts[lang].owner;
  const backend = createClient(process.env.AMPLIFY_BACKEND_URL!, process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY!);
  const { data, error } = await backend.rpc("get_owner_plan", { p_token: token });
  const wrongLink = error?.message === "NOT_FOUND";
  return (
    <>
      <div className="bg-side"><div className="mx-auto max-w-xl"><Header lang={lang} dark /></div></div>
      {error ? (
        <main className="mx-auto max-w-xl px-4 py-16">
          <h1 className="display text-3xl">{wrongLink ? t.invalidTitle : t.unavailableTitle}</h1>
          <p className="mt-3 text-lg">{wrongLink ? t.invalidText : t.unavailableText}</p>
        </main>
      ) : (
        <OwnerPlan lang={lang} token={token} initial={data as OwnerPlanData} />
      )}
    </>
  );
}
