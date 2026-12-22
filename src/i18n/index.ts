import { en } from "./en";
import { es } from "./es";

export const LANGS = ["en", "es"] as const;
export type Lang = (typeof LANGS)[number];
export const dicts = { en, es };
export const isLang = (v: string): v is Lang => LANGS.includes(v as Lang);

export function pickLang(acceptLanguage: string | null): Lang {
  const first = acceptLanguage?.split(",").map((l) => l.trim().slice(0, 2).toLowerCase()).find(isLang);
  return first ?? "en";
}
export const errorText = (lang: Lang, code?: string) => dicts[lang].errors[code ?? ""] ?? dicts[lang].errors.fallback;
