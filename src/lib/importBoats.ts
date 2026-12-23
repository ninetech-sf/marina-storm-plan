import { LANGS, type Lang } from "../i18n";
import { freeSlips, type BoatRow, type MoveRow, type SlipRow } from "./board";

export const FIELDS = ["name", "length", "beam", "draft", "slip", "owner", "lastName", "phone", "lang"] as const;
export type Field = (typeof FIELDS)[number];
export type Columns = Partial<Record<Field, number>>;
export type Unit = "ft" | "m";
export type Options = { unit: Unit; prefix: string; lang: Lang };
export type Skip = "name" | "owner" | "length" | "beam" | "draft" | "exists";
export type Notice = "noSlip" | "slipUnknown" | "slipTaken" | "slipSmall" | "phone";
export type NewBoat = {
  name: string; length_ft: number; beam_ft: number; draft_ft: number;
  owner_name: string; owner_phone: string | null; owner_lang: Lang; slip_id: string | null;
};
export type Line = { row: number; name: string; slip: string; notices: Notice[]; skip?: Skip; boat?: NewBoat };

// How marina systems, CRMs and spreadsheets name each column. The most specific names go first.
const NAMES: Record<Field | "firstName", string> = {
  name: "boat name|vessel name|yacht name|name of boat|name of vessel|nombre del bote|nombre del barco|nombre de la embarcacion|nombre embarcacion|nom du bateau|nome do barco|nome da embarcacao|船名|boat|vessel|yacht|embarcacion|bote|barco|bateau|embarcacao|name|nombre|nom|nome",
  length: "loa|length overall|overall length|boat length|vessel length|length|eslora|eslora total|longueur|comprimento|船长",
  beam: "beam|max beam|boat beam|vessel beam|width|manga|largeur|bau|boca|船宽",
  draft: "draft|max draft|boat draft|vessel draft|draught|calado|tirant d eau|吃水",
  slip: "slip|slip number|slip no|slip name|slip code|slip id|assigned slip|berth|berth number|space|space number|amarre|atraque|puesto|muelle|place|vaga|泊位",
  owner: "owner name|owner full name|boat owner|owner|customer name|customer|account name|contact name|client name|client|full name|nombre del dueno|nombre del propietario|nombre del cliente|dueno|propietario|cliente|proprietaire|proprietario|dono|船主",
  firstName: "first name|owner first name|customer first name|nombre|nombres|prenom|given name",
  lastName: "last name|owner last name|customer last name|surname|family name|apellido|apellidos|nom de famille|sobrenome",
  phone: "mobile phone|cell phone|owner phone|mobile|cell|phone number|primary phone|phone|home phone|celular|telefono movil|telefono|movil|telephone|telefone|portable|电话",
  lang: "language|preferred language|owner language|idioma|idioma del dueno|langue|lingua|语言",
};
const UNIT_WORDS = /\b(ft|feet|foot|pies|m|mts?|meters?|metres?|metros?)\b/g;

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
// The database refuses characters that can disguise a name.
const clean = (text = "") => text.replace(/[\u0001-\u001F\u007F-\u009F\u200B-\u200F\u2028-\u202E\u2060-\u2069\uFEFF\s]+/g, " ").trim();

function matchColumns(cells: string[]): Columns {
  const titles = cells.map((c) => plain(c).replace(UNIT_WORDS, "").trim());
  const used = new Set<number>();
  const find = (field: Field | "firstName") => {
    for (const name of NAMES[field].split("|")) {
      const i = titles.findIndex((t, at) => t === name && !used.has(at));
      if (i >= 0) { used.add(i); return i; }
    }
  };
  const found: Columns = {};
  for (const field of ["length", "beam", "draft", "slip", "phone", "lang", "owner", "lastName"] as const) found[field] = find(field);
  if (found.owner !== undefined) delete found.lastName;
  else {
    // "Nombre" next to "Apellido" is a person; on its own it is the boat.
    const first = found.lastName === undefined ? undefined : find("firstName");
    found.owner = first ?? found.lastName;
    if (first === undefined) delete found.lastName;
  }
  found.name = find("name");
  return Object.fromEntries(Object.entries(found).filter(([, at]) => at !== undefined));
}

/** The row with the column titles. Reports often put a title or filters above it. */
export function findHeader(table: string[][]): { row: number; columns: Columns; unit: Unit } {
  let best = { row: 0, columns: matchColumns(table[0] ?? []) };
  table.slice(0, 20).forEach((cells, row) => {
    const columns = matchColumns(cells);
    if (Object.keys(columns).length > Object.keys(best.columns).length) best = { row, columns };
  });
  const title = best.columns.length === undefined ? "" : table[best.row][best.columns.length];
  return { ...best, unit: /\b(m|mts?|meters?|metres?|metros?)\b/.test(plain(title)) ? "m" : "ft" };
}

/** Feet with one decimal, from 36.5, 36'6", 36 ft 6 in or 11 m. */
export function parseSize(text: string, unit: Unit): number | null {
  const t = text.trim().toLowerCase().replace(/,/g, ".").replace(/[’′]/g, "'").replace(/[”″]|''/g, '"');
  const feet = t.match(/^(\d+(?:\.\d+)?)\s*(?:'|ft\.?|feet|pies)\s*(?:(\d+(?:\.\d+)?)\s*(?:"|in\.?|inches)?)?$/);
  if (feet) return Number(feet[2] ?? 0) < 12 ? Math.round((Number(feet[1]) + Number(feet[2] ?? 0) / 12) * 10) / 10 : null;
  const other = t.match(/^(\d+(?:\.\d+)?)\s*(m|mts?\.?|meters?|metres?|metros?)?$/);
  if (!other) return null;
  return Math.round(Number(other[1]) * (other[2] || unit === "m" ? 3.28084 : 1) * 10) / 10;
}

/** WhatsApp needs the country code, and most lists leave it out. */
export function parsePhone(text: string, prefix: string): string | null {
  const code = prefix.replace(/\D/g, "");
  let phone = clean(text).replace(/^00/, "+");
  if (code && !phone.startsWith("+")) {
    const digits = phone.replace(/\D/g, "");
    phone = digits.startsWith(code) && digits.length > 10 ? `+${phone}` : `+${code} ${phone}`;
  }
  return /^\+?[0-9 ().-]{7,24}$/.test(phone) ? phone : null;
}

/** A1, a-01 and "Slip A 1" are the same slip. */
export const slipKey = (code: string) =>
  (plain(code).replace(/\b(dock|slip|berth|pier|muelle|amarre|quai|cais)\b/g, "").match(/\p{L}+|\p{N}+/gu) ?? []).map((part) => part.replace(/^0+(?=\d)/, "")).join("-");

const LANG_WORDS: Record<Lang, string[]> = {
  en: ["en", "english", "ingles"], es: ["es", "spanish", "espanol"], pt: ["pt", "portuguese", "portugues"], fr: ["fr", "french", "francais", "frances"], zh: ["zh", "chinese", "chino", "中文"],
};

/** Says what would happen with each row, before anything is saved. */
export function checkRows(table: string[][], { row: header, columns }: { row: number; columns: Columns }, { unit, prefix, lang }: Options,
  board: { slips: SlipRow[]; boats: BoatRow[]; moves: MoveRow[] }): Line[] {
  const identity = (name: string, owner: string) => `${plain(name)}|${plain(owner)}`;
  const known = new Set(board.boats.map((b) => identity(b.name, b.owner_name)));
  const byKey = new Map(board.slips.map((s) => [slipKey(s.code), s]));
  const given = new Set<string>();

  return table.flatMap((cells, i): Line[] => {
    if (i <= header || cells.every((c) => !c.trim())) return [];
    const get = (field: Field) => clean(columns[field] === undefined ? "" : cells[columns[field]]);
    const line: Line = { row: i + 1, name: get("name"), slip: get("slip"), notices: [] };
    const skip = (reason: Skip): Line[] => [{ ...line, skip: reason }];

    const owner = `${get("owner")} ${get("lastName")}`.trim();
    const [length_ft, beam_ft, draft_ft] = [parseSize(get("length"), unit), parseSize(get("beam"), unit), parseSize(get("draft"), unit)];
    if (!line.name || line.name.length > 80) return skip("name");
    if (!owner || owner.length > 120) return skip("owner");
    if (length_ft === null || length_ft < 1 || length_ft > 400) return skip("length");
    if (beam_ft === null || beam_ft < 1 || beam_ft > 100) return skip("beam");
    if (draft_ft === null || draft_ft > 100) return skip("draft");
    const id = identity(line.name, owner);
    if (known.has(id)) return skip("exists");
    known.add(id);

    const slip = byKey.get(slipKey(line.slip));
    const size = { length_ft, beam_ft, draft_ft };
    if (!line.slip) line.notices.push("noSlip");
    else if (!slip) line.notices.push("slipUnknown");
    else if (given.has(slip.id) || !freeSlips([slip], board.boats, board.moves, { length_ft: 0, beam_ft: 0, draft_ft: 0 }).length) line.notices.push("slipTaken");
    else if (!freeSlips([slip], [], [], size).length) line.notices.push("slipSmall");
    const placed = slip && !line.notices.length ? slip.id : null;
    if (placed) given.add(placed);

    const phone = parsePhone(get("phone"), prefix);
    if (get("phone") && !phone) line.notices.push("phone");
    const spoken = plain(get("lang")).split(" ")[0];
    return [{ ...line, boat: {
      name: line.name, ...size, owner_name: owner, owner_phone: get("phone") ? phone : null,
      owner_lang: LANGS.find((l) => LANG_WORDS[l].includes(spoken)) ?? lang, slip_id: placed,
    } }];
  });
}

/** The first sheet of an .xlsx, or a CSV. It is read on this device; the file is never uploaded. */
export async function readTable(file: File): Promise<string[][]> {
  try {
    if (file.size > 2_000_000) throw new Error("size");
    let table: string[][];
    if (/\.xlsx$/i.test(file.name)) {
      const { readSheet } = await import("read-excel-file/universal-single-thread");
      table = (await readSheet(file)).map((row) => row.map((cell) => (cell === null ? "" : String(cell))));
    } else if (/\.(csv|tsv|txt)$/i.test(file.name)) {
      const { default: Papa } = await import("papaparse");
      const bytes = await file.arrayBuffer();
      let text: string;
      try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
      catch { text = new TextDecoder("windows-1252").decode(bytes); } // Excel on Windows
      table = Papa.parse<string[]>(text).data;
    } else throw new Error("type");
    if (table.length < 2) throw new Error("empty");
    return table;
  } catch {
    throw new Error("INVALID_FILE");
  }
}
