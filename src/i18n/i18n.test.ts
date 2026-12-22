import { expect, it } from "vitest";
import { dicts, LANGS, pickLang } from "./index";

it.each([
  ["es-PR,es;q=0.9,en;q=0.8", "es"],
  ["pt-BR,en;q=0.5", "pt"],
  ["zh-CN,zh;q=0.9", "zh"],
  ["it-IT,fr;q=0.7,en;q=0.5", "fr"],
  ["de-DE", "en"],
  [null, "en"],
])("picks the language for %s", (header, lang) => expect(pickLang(header)).toBe(lang));

it.each(LANGS)("%s has every text, task and error, none of them empty", (lang) => {
  const texts = (value: unknown, path = ""): [string, string][] =>
    typeof value === "object" && value ? Object.entries(value).flatMap(([k, v]) => texts(v, `${path}.${k}`))
      : [[path, typeof value === "function" ? String(value(3, 4, 5, 6)) : String(value)]];
  const mine = texts(dicts[lang]);
  expect(mine.map(([path]) => path).sort()).toEqual(texts(dicts.en).map(([path]) => path).sort());
  expect(mine.filter(([, text]) => !text.trim() || text.includes("undefined"))).toEqual([]);
});
