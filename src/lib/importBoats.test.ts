import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { checkRows, findHeader, parsePhone, parseSize, readTable, slipKey, type Options } from "./importBoats";
import type { BoatRow, SlipRow } from "./board";

const slip = (id: string, code: string, over = {}) =>
  ({ id, code, length_ft: 45, beam_ft: 15, depth_ft: 8, exposure: 1, map_x: 0, map_y: 0, ...over }) as SlipRow;
const slips = [slip("s1", "A1"), slip("s2", "A2"), slip("s3", "A3", { length_ft: 20 }), slip("s11", "A11")];
const inA1 = { id: "b1", name: "La Perla", owner_name: "Ana Ríos", slip_id: "s1" } as BoatRow;
const options: Options = { unit: "ft", prefix: "", lang: "en" };
const HEADER = ["Vessel Name", "LOA", "Beam", "Draft", "Slip #", "Owner", "Mobile Phone", "Language"];
const row = (over: Record<number, string> = {}) => HEADER.map((_, i) => over[i] ?? ["Osprey", "36", "12", "4", "A2", "Tom Lee", "+1 555 0100", "Spanish"][i]);
const check = (rows: string[][], over: Partial<Options> = {}, header = HEADER) => {
  const table = [header, ...rows];
  return checkRows(table, findHeader(table), { ...options, ...over }, { slips, boats: [inA1], moves: [] });
};

it.each([
  ["Salesforce report under a title", [["Boats report"], [], ["Boat Name", "Length (ft)", "Beam (ft)", "Draft (ft)", "Slip", "First Name", "Last Name", "Phone"]],
    { row: 2, unit: "ft", columns: { name: 0, length: 1, beam: 2, draft: 3, slip: 4, owner: 5, lastName: 6, phone: 7 } }],
  ["Spanish, in metres", [["Embarcación", "Eslora (m)", "Manga (m)", "Calado (m)", "Amarre", "Propietario", "Teléfono", "Idioma"]],
    { row: 0, unit: "m", columns: { name: 0, length: 1, beam: 2, draft: 3, slip: 4, owner: 5, phone: 6, lang: 7 } }],
  ["a full owner name wins over its parts", [["Boat", "Customer Name", "First Name", "Last Name"]], { row: 0, unit: "ft", columns: { name: 0, owner: 1 } }],
  ["only a last name", [["Boat", "Last Name"]], { row: 0, unit: "ft", columns: { name: 0, owner: 1 } }],
  ["nothing known", [["x", "y"]], { row: 0, unit: "ft", columns: {} }],
])("finds the columns: %s", (_, table, found) => expect(findHeader(table)).toEqual(found));

it.each([
  ["36", "ft", 36], ["36.5", "ft", 36.5], ["36,5", "ft", 36.5], ["36'6\"", "ft", 36.5], ["36' 6", "ft", 36.5], ["36 ft 6 in", "ft", 36.5],
  ["36ft", "m", 36], ["11 m", "ft", 36.1], ["11", "m", 36.1], ["0", "ft", 0], ["", "ft", null], ["about 30", "ft", null], ["-4", "ft", null], ["36'14\"", "ft", null],
] as const)("reads the size %j in %s", (text, unit, feet) => expect(parseSize(text, unit)).toBe(feet));

it.each([
  ["787-555-0100", "+1", "+1 787-555-0100"], ["1 787 555 0100", "+1", "+1 787 555 0100"], ["+507 6000-0000", "+1", "+507 6000-0000"],
  ["00507 60000000", "", "+507 60000000"], ["787-555-0100", "", "787-555-0100"], ["ask Ana", "+1", null], ["555-0100 ext. 4", "", null],
])("reads the phone %j with code %j", (text, prefix, phone) => expect(parsePhone(text, prefix)).toBe(phone));

it("matches slips however they are written, without mixing two of them", () => {
  for (const same of ["A1", "a-01", "A 1", "Slip A1", "A-Dock 1"]) expect(slipKey(same)).toBe(slipKey("A1"));
  expect(slipKey("A1-1")).not.toBe(slipKey("A11"));
});

it("gets a boat ready with its slip, phone and language", () => {
  expect(check([row()])).toEqual([{ row: 2, name: "Osprey", slip: "A2", notices: [],
    boat: { name: "Osprey", length_ft: 36, beam_ft: 12, draft_ft: 4, owner_name: "Tom Lee", owner_phone: "+1 555 0100", owner_lang: "es", slip_id: "s2" } }]);
});

it("joins first and last names and skips blank rows, keeping the row numbers of the file", () => {
  const header = [...HEADER.slice(0, 5), "First Name", "Mobile Phone", "Last Name"];
  const [only] = check([HEADER.map(() => " "), row({ 5: "Ana", 7: "Ríos" })], {}, header);
  expect(only).toMatchObject({ row: 3, boat: { owner_name: "Ana Ríos", owner_lang: "en" } });
});

it.each([
  [{ 0: "" }, "name"], [{ 0: "x".repeat(81) }, "name"], [{ 5: "" }, "owner"], [{ 1: "big" }, "length"], [{ 1: "500" }, "length"], [{ 2: "" }, "beam"], [{ 3: "" }, "draft"],
  [{ 0: "la perla ", 5: "ana rios" }, "exists"],
] as const)("leaves out %j", (over, skip) => {
  const [line] = check([row(over)]);
  expect(line.skip).toBe(skip);
  expect(line.boat).toBeUndefined();
});

it("leaves out a boat repeated in the file", () => expect(check([row(), row({ 4: "" })]).map((l) => l.skip)).toEqual([undefined, "exists"]));

it.each([
  [{ 4: "" }, "noSlip"], [{ 4: "Z9" }, "slipUnknown"], [{ 4: "A1" }, "slipTaken"], [{ 4: "A3" }, "slipSmall"],
] as const)("imports without a slip when the file says %j", (over, notice) => {
  const [line] = check([row(over)]);
  expect(line.notices).toEqual([notice]);
  expect(line.boat?.slip_id).toBeNull();
});

it("gives a slip only to the first boat that asks for it", () => {
  const [first, second] = check([row(), row({ 0: "Heron" })]);
  expect([first.boat?.slip_id, second.boat?.slip_id, second.notices]).toEqual(["s2", null, ["slipTaken"]]);
});

it("says when a phone cannot be used", () => expect(check([row({ 6: "call Ana" })])[0]).toMatchObject({ notices: ["phone"], boat: { owner_phone: null } }));

it("cleans characters that hide or break text", () => expect(check([row({ 0: "Os\u202Eprey\n" })])[0].boat?.name).toBe("Os prey"));

const file = (name: string, content: BlobPart) => new File([content], name);
it.each([
  ["commas", new TextEncoder().encode('\uFEFFBoat,Owner\n"La ""Perla""","Ríos, Ana"')],
  ["semicolons from Excel on Windows", new Uint8Array([..."Boat;Owner\nLa \"Perla\";R"].map((c) => c.charCodeAt(0)).concat(0xed, ..."os, Ana".split("").map((c) => c.charCodeAt(0))))],
])("reads a CSV with %s", async (_, bytes) => expect(await readTable(file("boats.csv", bytes))).toEqual([["Boat", "Owner"], ['La "Perla"', "Ríos, Ana"]]));

it("reads the first sheet of an Excel file", async () =>
  expect(await readTable(file("Boats.XLSX", readFileSync("src/lib/__fixtures__/boats.xlsx")))).toEqual([
    ["Boats report", "", "", ""], ["", "", "", ""], ["Boat Name", "Length (ft)", "Slip", "Owner"], ["Ola", "36.5", "12", "Ana Ríos"], ["Tern", "", "A2", "Tom Lee"]]));

it("reads the sample file that the app offers", async () => {
  const table = await readTable(file("sample.csv", readFileSync("public/sample-boats.csv")));
  const header = findHeader(table);
  expect(Object.keys(header.columns).length).toBe(9);
  const lines = checkRows(table, header, options, { slips: [slip("a6", "A6")], boats: [], moves: [] });
  expect(lines[1].boat).toMatchObject({ length_ft: 38.5, slip_id: "a6", owner_name: "Iván Salgado", owner_lang: "es" });
  expect(lines.map((l) => l.skip).filter(Boolean)).toEqual(["beam"]);
});

it.each([["old.xls", "x"], ["fake.xlsx", "not a workbook"], ["empty.csv", ""], ["huge.csv", "a,b\n".repeat(600_000)]])("refuses %s", async (name, content) =>
  expect(readTable(file(name, content))).rejects.toThrow("INVALID_FILE"));
