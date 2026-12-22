import { en } from "./en";
import { es } from "./es";
import { fr } from "./fr";
import { pt } from "./pt";
import { zh } from "./zh";

export const LANGS = ["en", "es", "pt", "fr", "zh"] as const;
export type Lang = (typeof LANGS)[number];
export const dicts = { en, es, pt, fr, zh };
export const LANG_NAMES: Record<Lang, string> = { en: "English", es: "Español", pt: "Português", fr: "Français", zh: "中文" };
export const isLang = (v: string): v is Lang => LANGS.includes(v as Lang);

export function pickLang(acceptLanguage: string | null): Lang {
  const first = acceptLanguage?.split(",").map((l) => l.trim().slice(0, 2).toLowerCase()).find(isLang);
  return first ?? "en";
}
export const errorText = (lang: Lang, code?: string) => dicts[lang].errors[code ?? ""] ?? dicts[lang].errors.fallback;
