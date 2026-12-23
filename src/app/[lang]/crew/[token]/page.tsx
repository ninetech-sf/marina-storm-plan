import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { CrewPage } from "@/components/crew/CrewPage";
import { Header } from "@/components/Header";
import { dicts, isLang } from "@/i18n";
import type { CrewPlan } from "@/lib/crew";

export const dynamic = "force-dynamic";
export const viewport: Viewport = { themeColor: "#0f3d47" };

export async function generateMetadata({ params }: PageProps<"/[lang]/crew/[token]">): Promise<Metadata> {
  const { lang, token } = await params;
  if (!isLang(lang)) return {};
  return {
    title: dicts[lang].crew.title, robots: { index: false, follow: false },
    manifest: `/${lang}/crew/${token}/manifest.webmanifest`, appleWebApp: { capable: true, title: "Holdfast" },
  };
}

export default async function Page({ params }: PageProps<"/[lang]/crew/[token]">) {
  const { lang, token } = await params;
  if (!isLang(lang)) notFound();
  const t = dicts[lang];
  const backend = createClient(process.env.AMPLIFY_BACKEND_URL!, process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY!);
  const { data, error } = await backend.rpc("get_crew_plan", { p_token: token });
  return (
    <>
      <div className="bg-side"><div className="mx-auto max-w-xl"><Header lang={lang} dark /></div></div>
      {error ? (
        <main className="mx-auto max-w-xl px-4 py-16">
          <p className="text-xl font-semibold">{error.message === "NOT_FOUND" ? t.crew.turnedOff : t.errors.offline}</p>
        </main>
      ) : (
        // eslint-disable-next-line react-hooks/purity -- rendered once per request, on the server
        <CrewPage lang={lang} token={token} initial={data as CrewPlan} loadedAt={Date.now()} />
      )}
    </>
  );
}
