import { expect, it } from "vitest";
import { dicts, pickLang } from "./index";

it.each([
  ["es-PR,es;q=0.9,en;q=0.8", "es"],
  ["fr-FR,es;q=0.7,en;q=0.5", "es"],
  ["de-DE", "en"],
  [null, "en"],
])("picks the language for %s", (header, lang) => expect(pickLang(header)).toBe(lang));

it("translates every task and error in both languages", () => {
  expect(Object.keys(dicts.es.tasks)).toEqual(Object.keys(dicts.en.tasks));
  expect(Object.keys(dicts.es.errors)).toEqual(Object.keys(dicts.en.errors));
});
