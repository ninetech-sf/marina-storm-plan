import { dicts, isLang } from "@/i18n";

/** Each crew installs its own link, so the icon opens straight on its boats. */
export async function GET(_: Request, { params }: RouteContext<"/[lang]/crew/[token]/manifest.webmanifest">) {
  const { lang, token } = await params;
  if (!isLang(lang) || !/^[0-9a-f]{64}$/.test(token)) return new Response(null, { status: 404 });
  const path = `/${lang}/crew/${token}`;
  return Response.json({
    id: path, start_url: path, scope: "/", display: "standalone", lang,
    name: `Holdfast, ${dicts[lang].crew.title.toLowerCase()}`, short_name: "Holdfast",
    background_color: "#ffffff", theme_color: "#0f3d47",
    icons: [192, 512].flatMap((n) => ["any", "maskable"].map((purpose) => ({ src: `/icon-${n}.png`, sizes: `${n}x${n}`, type: "image/png", purpose }))),
  }, { headers: { "content-type": "application/manifest+json" } });
}
