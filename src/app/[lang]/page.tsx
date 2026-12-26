import { notFound } from "next/navigation";
import Link from "next/link";
import { AuthReturn } from "@/components/AuthReturn";
import { DemoButton } from "@/components/DemoButton";
import { Header } from "@/components/Header";
import { MarinaMap } from "@/components/MarinaMap";
import { dicts, isLang } from "@/i18n";
import { sample } from "@/lib/sample";

export default async function Landing({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const t = dicts[lang].landing;
  return (
    <>
      <div className="bg-water-50">
        <AuthReturn lang={lang} />
        <Header lang={lang}><Link className="btn" href={`/${lang}/start`}>{dicts[lang].start.link}</Link></Header>
        <main className="mx-auto grid max-w-[1320px] items-center gap-8 px-4 pt-6 pb-12 sm:px-6 lg:grid-cols-[5fr_7fr] lg:gap-12 lg:pt-10 lg:pb-16">
          <div>
            <h1 className="display text-[clamp(2.25rem,5vw,3.75rem)]">{t.title}</h1>
            <p className="mt-5 mb-7 max-w-[52ch] text-lg leading-relaxed">{t.intro}</p>
            <DemoButton lang={lang} />
          </div>
          <figure className="min-w-0">
            <div className="overflow-hidden rounded-2xl border border-line shadow-float">
              <MarinaMap lang={lang} {...sample} />
            </div>
            <figcaption className="mt-4 text-muted">{t.mapCaption}</figcaption>
          </figure>
        </main>
      </div>
      <section className="mx-auto max-w-[1320px] px-4 py-14 sm:px-6">
        <h2 className="display text-3xl">{t.stepsTitle}</h2>
        <ol className="mt-8 grid gap-8 md:grid-cols-3">
          {t.steps.map(([title, text]) => (
            <li key={title} className="panel p-5">
              <h3 className="text-xl font-bold">{title}</h3>
              <p className="mt-2 leading-relaxed text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </section>
      <footer className="bg-side px-4 py-8 text-paper sm:px-6">
        <div className="mx-auto max-w-[1320px] space-y-2">
          <p className="font-semibold">{t.safety}</p>
          <p className="text-side-ink">{t.footer}</p>
          <p className="text-sm text-side-ink">{dicts[lang].builtWith}</p>
        </div>
      </footer>
    </>
  );
}
