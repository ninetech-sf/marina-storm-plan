import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { notFound } from "next/navigation";
import { dicts, isLang, LANGS } from "@/i18n";
import "../globals.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta" });

// Each page carries its own script nonce, so none can be built ahead.
export const dynamic = "force-dynamic";
export const dynamicParams = false;
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLang(lang)) return {};
  const t = dicts[lang];
  return {
    title: { default: `Holdfast | ${t.tagline}`, template: "%s | Holdfast" },
    description: t.landing.intro,
    icons: { icon: "/icon.svg", apple: "/icon-180.png" },
  };
}

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return (
    <html lang={lang} className={`${jakarta.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
