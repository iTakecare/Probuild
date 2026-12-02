/**
 * Lecture d'un métré ou d'un devis existant : fichier Excel (.xlsx), CSV, PDF (voir importPdf.ts), ou tableau collé.
 * Sans dépendance : un .xlsx est une archive zip de fichiers XML, lue ici avec les outils du navigateur.
 * Rend une grille de texte ; la correspondance des colonnes et les contrôles sont faits par `toImportRows`.
 */
import { parseNumber } from "./calc";
import type { ImportRow } from "./types";

export type Grid = string[][];

// ----- CSV et texte collé -----

/** Séparateur le plus probable : tabulation (collage depuis Excel), point-virgule (CSV belge) ou virgule. */
function detectDelimiter(text: string): string {
  const head = text.split(/\r?\n/).slice(0, 10).join("\n");
  const count = (c: string) => head.split(c).length - 1;
  const [tab, semi, comma] = [count("\t"), count(";"), count(",")];
  if (tab >= semi && tab >= comma && tab > 0) return "\t";
  return semi >= comma ? ";" : ",";
}

export function parseDelimited(text: string): Grid {
  const d = detectDelimiter(text);
  const rows: Grid = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === d) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c !== ""));
}

// ----- Excel (.xlsx) -----

const u16 = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8);
const u32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Fichiers d'une archive zip dont le nom passe le filtre (répertoire central, méthodes « stocké » et « deflate »). */
async function unzip(bytes: Uint8Array, want: (name: string) => boolean): Promise<Map<string, string>> {
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 66_000); i--) {
    if (u32(bytes, i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("zip");
  const total = u16(bytes, eocd + 10);
  let p = u32(bytes, eocd + 16);
  const out = new Map<string, string>();
  const utf8 = new TextDecoder("utf-8");
  for (let n = 0; n < total; n++) {
    if (u32(bytes, p) !== 0x02014b50) break;
    const method = u16(bytes, p + 10);
    const size = u32(bytes, p + 20);
    const nameLen = u16(bytes, p + 28);
    const extraLen = u16(bytes, p + 30);
    const commentLen = u16(bytes, p + 32);
    const local = u32(bytes, p + 42);
    const name = utf8.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    if (!want(name)) continue;
    const start = local + 30 + u16(bytes, local + 26) + u16(bytes, local + 28);
    const raw = bytes.subarray(start, start + size);
    const data = method === 0 ? raw : method === 8 ? await inflateRaw(raw) : null;
    if (data) out.set(name, utf8.decode(data));
  }
  return out;
}

const xmlText = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_m, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&");

/** Texte d'une cellule riche : tous ses <t>, sans les lectures phonétiques. */
const richText = (xml: string) => [...xml.replace(/<rPh[\s\S]*?<\/rPh>/g, "").matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => xmlText(m[1])).join("");

const colIndex = (ref: string) => {
  let n = 0;
  for (const ch of ref.replace(/[^A-Z]/g, "")) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};

/** Première feuille d'un classeur .xlsx, en grille de texte. */
export async function parseXlsx(buffer: ArrayBuffer): Promise<Grid> {
  const files = await unzip(new Uint8Array(buffer), (n) => n === "xl/sharedStrings.xml" || /^xl\/worksheets\/[^/]+\.xml$/.test(n));
  const shared = [...(files.get("xl/sharedStrings.xml") ?? "").matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map((m) => richText(m[1] ?? ""));
  const sheetName = files.has("xl/worksheets/sheet1.xml") ? "xl/worksheets/sheet1.xml" : [...files.keys()].filter((k) => k.startsWith("xl/worksheets/")).sort()[0];
  const sheet = sheetName ? files.get(sheetName) : undefined;
  if (!sheet) throw new Error("sheet");
  const grid: Grid = [];
  for (const rowMatch of sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const row: string[] = [];
    let next = 0;
    for (const c of rowMatch[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1];
      const body = c[2] ?? "";
      const ref = /\br="([A-Z]+)\d+"/.exec(attrs)?.[1];
      const col = ref ? colIndex(ref) : next;
      next = col + 1;
      const type = /\bt="(\w+)"/.exec(attrs)?.[1];
      const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
      let value = "";
      if (type === "s") value = shared[Number(v)] ?? "";
      else if (type === "inlineStr") value = richText(body);
      else if (v !== undefined) value = xmlText(v);
      row[col] = value.trim();
    }
    grid.push(Array.from(row, (x) => x ?? ""));
  }
  return grid.filter((r) => r.some((c) => c !== ""));
}

/** Lit un fichier déposé : .xlsx, PDF contenant du texte, sinon texte délimité. Le format .xls (ancien Excel binaire) n'est pas lu. */
export async function readGrid(file: File): Promise<Grid> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".xlsx") || name.endsWith(".xlsm")) return parseXlsx(await file.arrayBuffer());
  if (name.endsWith(".pdf")) return (await import("./importPdf")).parsePdf(await file.arrayBuffer());
  if (name.endsWith(".xls")) throw new Error("unsupported");
  return parseDelimited(await file.text());
}

// ----- Correspondance des colonnes -----

export const FIELDS = ["ref", "label", "unit", "quantity", "unit_price", "lot", "description"] as const;
export type Field = (typeof FIELDS)[number];
export type Mapping = Partial<Record<Field, number>>;

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9°]+/g, " ")
    .trim();

/** Mots d'en-tête reconnus, du plus sûr au moins sûr (français, néerlandais, anglais des métrés courants). */
const HEADERS: Record<Field, string[]> = {
  ref: ["ref", "reference", "code", "n°", "no", "numero", "article", "art", "poste", "item", "nr", "post"],
  label: ["libelle", "designation", "intitule", "denomination", "description des travaux", "travaux", "ouvrage", "omschrijving", "label", "description"],
  unit: ["unite", "un", "u", "eenheid", "unit", "nature"],
  quantity: ["quantite", "qte", "qt", "q", "quantites", "metre", "hoeveelheid", "quantity", "qty"],
  unit_price: ["prix unitaire", "p u", "pu", "pu htva", "prix unit", "prix", "eenheidsprijs", "unit price", "price"],
  lot: ["lot", "chapitre", "titre", "section", "categorie"],
  description: ["cahier des charges", "descriptif", "description", "remarque", "remarques", "commentaire", "specification", "detail"],
};

/** Ligne d'en-tête : la première des 15 premières lignes où au moins deux colonnes sont reconnues. */
export function detectHeader(grid: Grid): { headerRow: number; mapping: Mapping } {
  for (let r = 0; r < Math.min(grid.length, 15); r++) {
    const mapping = guessMapping(grid[r]);
    if (mapping.label !== undefined && Object.keys(mapping).length >= 2) return { headerRow: r, mapping };
  }
  return { headerRow: -1, mapping: {} };
}

export function guessMapping(header: string[]): Mapping {
  const cells = header.map(plain);
  const mapping: Mapping = {};
  const used = new Set<number>();
  for (const field of ["ref", "unit", "quantity", "unit_price", "lot", "label", "description"] as Field[]) {
    let found = -1;
    for (const word of HEADERS[field]) {
      found = cells.findIndex((c, i) => !used.has(i) && (c === word || c.startsWith(`${word} `)));
      if (found >= 0) break;
    }
    if (found >= 0) {
      mapping[field] = found;
      used.add(found);
    }
  }
  return mapping;
}

// ----- Lignes de métré et contrôles (§ 3.5 : quantité manquante, unité incohérente, poste sans description) -----

const UNITS = new Set(["m", "m²", "m³", "mct", "ml", "mc", "pce", "pc", "p", "st", "u", "h", "j", "kg", "t", "l", "ff", "fft", "ft", "forfait", "ens", "sog", "pg", "qp", "qf", "vh", "tp"]);
export const normalizeUnit = (raw: string) => {
  const u = raw.trim().toLowerCase().replace(/\.$/, "");
  if (u === "m2" || u === "m^2") return "m²";
  if (u === "m3" || u === "m^3") return "m³";
  return u;
};

export function toImportRows(grid: Grid, headerRow: number, mapping: Mapping): ImportRow[] {
  const at = (row: string[], f: Field) => (mapping[f] === undefined ? "" : (row[mapping[f]!] ?? "").trim());
  const rows: ImportRow[] = [];
  let currentLot = "";
  for (const row of grid.slice(headerRow + 1)) {
    const label = at(row, "label");
    if (!label) continue;
    const quantity = parseNumber(at(row, "quantity"));
    const unit = normalizeUnit(at(row, "unit"));
    const unitPrice = parseNumber(at(row, "unit_price"));
    const lotCell = at(row, "lot");
    if (lotCell) currentLot = lotCell;
    // Sans colonne « lot » : une ligne sans quantité, ni unité, ni prix est un titre de chapitre.
    if (mapping.lot === undefined && quantity === null && !unit && unitPrice === null) {
      currentLot = [at(row, "ref"), label].filter(Boolean).join(" ");
      continue;
    }
    const description = at(row, "description");
    const issues: string[] = [];
    if (quantity === null || quantity === 0) issues.push("quantity");
    if (!unit) issues.push("unit");
    else if (!UNITS.has(unit)) issues.push("oddUnit");
    if (mapping.description !== undefined && !description) issues.push("description");
    rows.push({ ref: at(row, "ref"), label, unit: unit || "pce", quantity, unit_price: unitPrice, description, lot: currentLot, issues, library_item_id: null });
  }
  return rows;
}
