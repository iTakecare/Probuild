/**
 * Tableau d'un devis en PDF, quand sa ligne d'en-tête ne nomme pas toutes les colonnes (« Quantité · Prix unitaire ·
 * Total » au-dessus des chiffres, rien au-dessus des libellés) ou qu'il n'en a pas : les postes se reconnaissent à
 * leurs colonnes de chiffres en fin de ligne, pas à l'en-tête.
 *
 *  - un poste est une ligne qui finit par au moins deux nombres (quantité, prix unitaire, puis le total s'il y est),
 *    précédés ou non d'une unité ;
 *  - un libellé écrit sur plusieurs lignes est recollé, que ses lignes de suite soient au-dessus de la ligne des
 *    chiffres (cellule alignée en bas, cas d'un tableur exporté en PDF) ou en dessous ;
 *  - une ligne de texte centrée, ou d'une autre police que les libellés, est un titre : le lot, et le sous-titre ;
 *  - le bloc de l'entreprise au-dessus du tableau, les lignes de total et de TVA et ce qui les suit sont écartés.
 *
 * Ce fichier n'importe rien : il s'essaie seul (node --test src/modules/devis/quoteTable.test.mjs).
 */

export interface PdfText {
  str: string;
  x: number;
  y: number;
  w: number;
  /** Police du texte, quand le lecteur de PDF la donne : elle distingue un titre d'un libellé. */
  font?: string;
}
export interface Cell {
  text: string;
  x0: number;
  x1: number;
  font?: string;
}
export interface Line {
  cells: Cell[];
  y: number;
  page: number;
}

/** Écart horizontal (en points) au-delà duquel deux textes d'une même ligne sont deux cellules. */
const GAP = 7;

/** Lignes d'une page, de haut en bas ; les textes voisins d'une même ligne forment une cellule. */
export function pageLines(items: PdfText[], page = 0): Line[] {
  const sorted = items.filter((i) => i.str.trim() !== "").sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: PdfText[][] = [];
  for (const it of sorted) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(last[0].y - it.y) <= 2.5) last.push(it);
    else lines.push([it]);
  }
  return lines.map((line) => {
    const cells: Cell[] = [];
    for (const it of line.sort((a, b) => a.x - b.x)) {
      const prev = cells[cells.length - 1];
      const gap = prev ? it.x - prev.x1 : Infinity;
      if (prev && gap < GAP) {
        prev.text += (gap > 0.8 && !prev.text.endsWith(" ") ? " " : "") + it.str;
        prev.x1 = it.x + it.w;
      } else cells.push({ text: it.str, x0: it.x, x1: it.x + it.w, font: it.font });
    }
    return { cells, y: line[0].y, page };
  });
}

/** En-tête de la grille rendue : `guessMapping` y reconnaît chaque colonne sans rien demander. */
export const QUOTE_HEADER = ["Réf", "Lot", "Libellé", "Description", "Unité", "Quantité", "Prix unitaire", "Total"];

// ----- Nombres et unités -----

/** Nombre écrit à la belge (« 1 250,50 € ») ou à l'anglaise ; null si la cellule porte autre chose qu'un nombre. */
export function cellNumber(raw: string): number | null {
  let s = raw.replace(/[\s\u00a0\u202f]/g, "").replace(/(€|eur|euros?)$/i, "").replace(/^€/, "");
  if (!/^-?\d[\d.,]*$/.test(s)) return null;
  if (s.includes(",") && s.includes(".")) s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  else s = s.replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const KNOWN_UNITS = new Set(["m", "m2", "m²", "m3", "m³", "mct", "ml", "mc", "pce", "pc", "pcs", "p", "st", "u", "h", "hr", "j", "kg", "t", "l", "ff", "fft", "ft", "fft.", "forfait", "ens", "sog", "pg", "qp", "qf", "vh", "tp", "pm"]);
const unitKey = (s: string) => s.trim().toLowerCase().replace(/\.$/, "");
const isKnownUnit = (s: string) => KNOWN_UNITS.has(unitKey(s));
/** Cellule courte qui a la forme d'une unité (« m2 », « pc », « fft », « h »). */
const looksLikeUnit = (s: string) => isKnownUnit(s) || /^[a-zµ²³/.]{1,5}[23²³]?$/.test(s.trim());

// ----- Lecture des lignes -----

interface Parsed {
  line: Line;
  /** Cellules de texte à gauche des chiffres */
  text: Cell[];
  unit: string;
  nums: string[];
  first: string;
}

function parseLine(line: Line): Parsed {
  const cells = line.cells.map((c) => ({ ...c, text: c.text.trim() })).filter((c) => c.text !== "");
  const nums: string[] = [];
  let unit = "";
  let i = cells.length - 1;
  for (; i >= 0; i--) {
    const c = cells[i];
    if (cellNumber(c.text) !== null) nums.unshift(c.text);
    // Une seule unité, à gauche des chiffres ou glissée entre la quantité et le prix ; jamais la première cellule
    // d'une ligne, sauf unité connue (un libellé court comme « WC » n'est pas une unité).
    else if (!unit && nums.length > 0 && looksLikeUnit(c.text) && (i > 0 || isKnownUnit(c.text))) unit = c.text;
    else break;
  }
  const text = cells.slice(0, i + 1);
  return { line, text, unit, nums, first: text[0]?.text ?? "" };
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9%]+/g, " ")
    .trim();

/** Ligne de total, de TVA, d'acompte… : jamais un poste. */
const TOTALS = /^(sous total|total|totaux|tva|tvac|htva|montant total|net a payer|a payer|acompte|remise|solde|totaal|btw)\b/;
/** Ligne qui clôt le tableau : ce qui suit (signatures, conditions) n'en fait plus partie. */
const CLOSING = /^(total|totaux|tva|tvac|htva|montant total|net a payer|totaal|btw)\b/;
const PAGE_NO = /^(page|pagina|blz)?\s*\d+\s*(\/|sur|de|van|of)\s*\d+$/i;

const HEAD_WORDS: Record<"quantity" | "unit_price" | "total" | "unit", RegExp> = {
  quantity: /\b(quantites?|qte|qt|hoeveelheid|quantity|qty)\b/,
  unit_price: /\b(prix unitaires?|prix unit|p u|pu|eenheidsprijs|unit price)\b/,
  total: /\b(total|montant|totaal|bedrag|amount)\b/,
  unit: /\b(unites?|eenheid)\b/,
};
/** Colonnes de chiffres nommées par une ligne d'en-tête partielle, dans leur ordre d'écriture. */
function headerOrder(line: Line): ("quantity" | "unit_price" | "total")[] {
  const text = fold(line.cells.map((c) => c.text).join(" | "));
  const found: { key: "quantity" | "unit_price" | "total"; at: number }[] = [];
  for (const key of ["quantity", "unit_price", "total"] as const) {
    const m = HEAD_WORDS[key].exec(text);
    if (m) found.push({ key, at: m.index });
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.key);
}
const isHeaderLine = (line: Line) => {
  const order = headerOrder(line);
  return order.length >= 2 && line.cells.every((c) => cellNumber(c.text) === null) && line.cells.map((c) => c.text).join(" ").length < 120;
};

const median = (values: number[]) => {
  const s = [...values].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};
const mode = <T,>(values: T[]): T | undefined => {
  const counts = new Map<T, number>();
  let best: T | undefined;
  for (const v of values) {
    const n = (counts.get(v) ?? 0) + 1;
    counts.set(v, n);
    if (best === undefined || n > (counts.get(best) ?? 0)) best = v;
  }
  return best;
};

/** Recolle des lignes de texte : un mot coupé par un trait d'union est recollé sans espace. */
function joinLines(parts: string[]): string {
  let out = "";
  for (const p of parts.map((x) => x.trim()).filter(Boolean)) out = !out ? p : /[\p{L}\d]-$/u.test(out) ? out + p : `${out} ${p}`;
  return out;
}

export interface TextLine {
  text: string;
  x0: number;
  x1: number;
}
const SENTENCE_END = /[.!?…]$/;
/** Une ligne qui finit ainsi appelle la suivante : elle ne clôt jamais un paragraphe. */
const OPEN_END = /[,;+\-/(]$|(^|\s)(et|ou|de|du|des|la|le|les|à|au|aux|avec|pour|sur|en|un|une|par|sans)$/i;
const UPPER_START = /^[\p{Lu}(«"!]/u;

/**
 * Libellé et description d'un poste écrit sur plusieurs lignes. Le libellé est le premier paragraphe : il s'arrête
 * à la ligne qui finit une phrase, ou à un retour à la ligne voulu (le premier mot de la ligne suivante tenait
 * encore dans la colonne) quand la suite commence par une majuscule ou que la ligne est la fin d'un texte replié.
 * La description est le reste. Un texte court, ou dont le reste ne ferait que quelques mots, reste entier.
 */
export function splitLabel(lines: TextLine[], colRight: number): { label: string; description: string } {
  const whole = joinLines(lines.map((l) => l.text));
  if (whole.length <= 110 || lines.length < 2) return { label: whole, description: "" };
  // Retour à la ligne voulu après la ligne i : le premier mot de la suivante y tenait encore.
  const hardBreak = lines.map((l, i) => {
    const next = lines[i + 1];
    if (!next) return true;
    const text = next.text.trim();
    const word = text.split(/\s+/)[0] ?? "";
    const wordWidth = text.length ? (word.length / text.length) * (next.x1 - next.x0) : 0;
    return l.x1 + 3 + wordWidth < colRight - 2;
  });
  let end = lines.length;
  let length = 0;
  for (let i = 0; i < lines.length - 1; i++) {
    const t = lines[i].text.trim();
    length += t.length + 1;
    const open = OPEN_END.test(t);
    const sentenceEnd = SENTENCE_END.test(t) || (/:$/.test(t) && length > 12);
    const wanted = hardBreak[i] && !open && (UPPER_START.test(lines[i + 1].text.trim()) || (i > 0 && !hardBreak[i - 1]));
    if (sentenceEnd || wanted || length > 200) {
      end = i + 1;
      break;
    }
  }
  if (end === lines.length) return { label: whole, description: "" };
  // La description garde ses paragraphes.
  const rest: string[] = [];
  let para: string[] = [];
  for (let i = end; i < lines.length; i++) {
    const t = lines[i].text.trim();
    para.push(t);
    const next = lines[i + 1]?.text.trim();
    if (next === undefined || SENTENCE_END.test(t) || /:$/.test(t) || (hardBreak[i] && !OPEN_END.test(t) && UPPER_START.test(next))) {
      rest.push(joinLines(para));
      para = [];
    }
  }
  const description = rest.join("\n");
  if (description.length < 25) return { label: whole, description: "" };
  return { label: joinLines(lines.slice(0, end).map((l) => l.text)), description };
}

/**
 * Grille d'un devis reconnu à ses colonnes de chiffres, sous l'en-tête `QUOTE_HEADER` ; null quand les lignes ne
 * portent pas un tel tableau (moins de trois postes).
 */
export function quoteGrid(all: Line[]): string[][] | null {
  // Pieds et têtes de page : la même ligne au même endroit sur la plupart des pages.
  const pages = new Set(all.map((l) => l.page)).size;
  const repeatKey = (l: Line) => `${Math.round(l.y / 3)}|${l.cells.map((c) => c.text.trim().replace(/\d+/g, "#")).join("|")}`;
  const repeats = new Map<string, number>();
  for (const l of all) repeats.set(repeatKey(l), (repeats.get(repeatKey(l)) ?? 0) + 1);
  const lines = all.filter((l) => {
    const text = l.cells.map((c) => c.text.trim()).join(" ");
    if (PAGE_NO.test(text)) return false;
    return !(pages >= 3 && (repeats.get(repeatKey(l)) ?? 0) >= Math.max(3, Math.ceil(pages * 0.6)));
  });

  const parsed = lines.map(parseLine);
  const isTotals = (p: Parsed) => TOTALS.test(fold(p.first || p.line.cells[0]?.text || ""));
  // « Remise en peinture » est un poste, « Remise 5 % » ne l'est pas : une ligne de total n'a pas d'unité.
  const isItem = (p: Parsed) => p.nums.length >= 2 && !(isTotals(p) && !p.unit);
  const firstItem = parsed.findIndex(isItem);
  if (firstItem < 0 || parsed.filter(isItem).length < 3) return null;

  // Début du tableau : la ligne d'en-tête partielle la plus proche au-dessus du premier poste, si elle existe.
  let header = -1;
  for (let i = firstItem - 1; i >= Math.max(0, firstItem - 12); i--) {
    if (isHeaderLine(lines[i])) {
      header = i;
      break;
    }
  }
  const headerText = header >= 0 ? fold(lines[header].cells.map((c) => c.text).join(" ")) : "";
  // Fin du tableau : la première ligne de total ou de TVA après le dernier poste.
  let lastItem = firstItem;
  parsed.forEach((p, i) => {
    if (isItem(p)) lastItem = i;
  });
  let end = parsed.length;
  for (let i = lastItem + 1; i < parsed.length; i++) {
    if (CLOSING.test(fold(parsed[i].line.cells[0]?.text ?? ""))) {
      end = i;
      break;
    }
  }

  // Colonnes de chiffres : celles que nomme l'en-tête, sinon quantité, prix unitaire, puis total.
  const k = Math.min(3, mode(parsed.filter(isItem).map((p) => Math.min(3, p.nums.length))) ?? 2);
  const named = header >= 0 ? headerOrder(lines[header]) : [];
  const order: ("quantity" | "unit_price" | "total")[] = named.length === k ? named : k >= 3 ? ["quantity", "unit_price", "total"] : ["quantity", "unit_price"];

  const items = parsed.filter(isItem);
  const bodyFont = mode(items.map((p) => p.text[0]?.font).filter((f): f is string => !!f));
  const left = median(items.filter((p) => p.text.length > 0).map((p) => p.text[0].x0));
  // Bord droit de la colonne des libellés : la ligne de texte la plus longue (les lignes de suite d'abord, une ligne
  // de poste pouvant déborder sur l'unité).
  const rightOf = (ps: Parsed[]) => Math.max(0, ...ps.filter((p) => p.text.length === 1 && Math.abs(p.text[0].x0 - left) < 12).map((p) => p.text[0].x1));
  const colRight = rightOf(parsed.slice(Math.max(header, 0), end).filter((p) => !isItem(p) && p.nums.length === 0)) || rightOf(items);
  const unitLeft = median(items.filter((p) => p.unit).map((p) => p.line.cells.find((c) => c.text.trim() === p.unit)?.x0 ?? 0).filter((x) => x > 0));

  type Kind = "item" | "title" | "subtitle" | "text" | "skip";
  const kindOf = (p: Parsed, i: number): Kind => {
    if (i <= header || i >= end) return "skip";
    if (isItem(p)) return "item";
    const text = p.line.cells.map((c) => c.text.trim()).join(" ");
    if (isTotals(p) || !p.first || (headerText && fold(text) === headerText)) return "skip";
    // Une ligne qui porte un seul nombre en fin (sous-total d'un lot) ou plusieurs cellules de texte n'est pas un titre.
    const alone = p.text.length === 1 && p.nums.length === 0 && !p.unit;
    if (alone && p.text[0].x0 > left + 15) return "title";
    if (alone && bodyFont && p.text[0].font && p.text[0].font !== bodyFont) return "subtitle";
    return "text";
  };
  const kinds = parsed.map(kindOf);

  // Sens des lignes de suite : au-dessus de la ligne des chiffres (cellule alignée en bas) ou en dessous.
  let above = 0;
  let below = 0;
  for (let i = 0; i < kinds.length; i++) {
    if (kinds[i] !== "text") continue;
    let a = i;
    while (a > 0 && kinds[a - 1] === "text") a--;
    let b = i;
    while (b < kinds.length - 1 && kinds[b + 1] === "text") b++;
    const before = a > 0 ? kinds[a - 1] : "skip";
    const after = b < kinds.length - 1 ? kinds[b + 1] : "skip";
    if (before !== "item" && after === "item") above += 2;
    else if (before === "item" && after !== "item") below += 2;
    else if (before === "item" && after === "item" && parsed[a - 1].line.page === parsed[b + 1].line.page) {
      const gapUp = parsed[a - 1].line.y - parsed[a].line.y;
      const gapDown = parsed[b].line.y - parsed[b + 1].line.y;
      if (Math.abs(gapUp - gapDown) > 0.5) gapDown < gapUp ? above++ : below++;
    }
    i = b;
  }
  const suiteAbove = above >= below;

  // Sans en-tête, les lignes au-dessus du premier poste ne lui appartiennent que si elles se suivent de près.
  const spacing = median(parsed.slice(1).map((p, i) => (p.line.page === parsed[i].line.page ? parsed[i].line.y - p.line.y : 0)).filter((g) => g > 0)) || 14;

  const rows: string[][] = [];
  let title = "";
  let subtitle = "";
  let pending: Parsed[] = [];
  let last: { row: string[]; lines: TextLine[] } | null = null;
  const lotName = () => (title && subtitle ? `${title} – ${subtitle}` : title || subtitle);
  const flush = () => {
    if (!last) return;
    const { label, description } = splitLabel(last.lines, colRight);
    last.row[2] = label;
    last.row[3] = description;
    last = null;
  };
  const textOf = (p: Parsed): TextLine => ({ text: p.text.map((c) => c.text).join(" "), x0: p.text[0]?.x0 ?? left, x1: p.text[p.text.length - 1]?.x1 ?? left });

  for (let i = 0; i < parsed.length; i++) {
    const p = parsed[i];
    const kind = kinds[i];
    if (kind === "skip") continue;
    if (kind === "title" || kind === "subtitle") {
      flush();
      pending = [];
      // Sans titre centré au-dessus, un titre d'une autre police est le lot lui-même.
      if (kind === "title" || !title) {
        title = p.first;
        subtitle = "";
      } else subtitle = p.first;
      continue;
    }
    if (kind === "text") {
      if (suiteAbove) pending.push(p);
      else if (last) last.lines.push(textOf(p));
      continue;
    }
    // Poste
    flush();
    let own = textOf(p);
    let unit = p.unit;
    // Unité collée au libellé (« … fourniture et pose pc ») : elle déborde dans la colonne des unités.
    if (!unit && unitLeft > 0 && own.x1 >= unitLeft - 2) {
      const m = /^(.*\S)\s+(\S{1,6})$/.exec(own.text);
      if (m && isKnownUnit(m[2])) {
        own = { ...own, text: m[1], x1: unitLeft - 4 };
        unit = m[2];
      }
    }
    let suite = suiteAbove ? pending : [];
    pending = [];
    if (header < 0 && rows.length === 0 && suite.length) {
      // Seules les lignes serrées juste au-dessus du premier poste sont son libellé.
      let from = suite.length;
      let below2 = p.line;
      while (from > 0 && suite[from - 1].line.page === below2.page && suite[from - 1].line.y - below2.y <= spacing * 1.6) {
        below2 = suite[from - 1].line;
        from--;
      }
      suite = suite.slice(from);
    }
    const textLines = [...suite.map(textOf), own].filter((l) => l.text.trim() !== "");
    // Référence d'architecte en tête de libellé (« 12.3 », « A-04 ») : colonne à part.
    let ref = "";
    const lead = (suite[0] ?? p).text;
    if (lead.length >= 2 && /^[A-Z]{0,2}\d+([.\-/]\d+)*[.)]?$/.test(lead[0].text) && textLines.length) {
      ref = lead[0].text;
      textLines[0] = { ...textLines[0], text: textLines[0].text.slice(ref.length).trim() };
    }
    const value = (key: "quantity" | "unit_price" | "total") => {
      const at = order.indexOf(key);
      // Une ligne qui porte plus de nombres que de colonnes : les derniers sont ceux du tableau.
      const nums = p.nums.length > order.length ? p.nums.slice(-order.length) : p.nums;
      return at >= 0 && at < nums.length ? nums[at] : "";
    };
    const row = [ref, lotName(), "", "", unit, value("quantity"), value("unit_price"), value("total")];
    rows.push(row);
    last = { row, lines: textLines };
  }
  flush();
  const kept = rows.filter((r) => r[2] !== "");
  return kept.length >= 3 ? [QUOTE_HEADER, ...kept] : null;
}

// ----- Total de ligne : quantité ou prix affichés arrondis -----

const roundTo = (n: number, decimals: number) => {
  const f = 10 ** decimals;
  return Math.round((n + Number.EPSILON * Math.sign(n)) * f) / f;
};
/** Nombre de décimales écrites dans une cellule (« 12,5 » : 1 ; « 576,65 € » : 2). */
export const decimalsOf = (raw: string) => {
  const m = /[.,](\d+)\D*$/.exec(raw.replace(/[\s\u00a0\u202f]/g, ""));
  return m && cellNumber(raw) !== null && !/^-?\d{1,3}(\.\d{3})+\D*$/.test(raw.replace(/[\s\u00a0\u202f]/g, "")) ? m[1].length : 0;
};

export interface Reconciled {
  quantity: number | null;
  unit_price: number | null;
  /** Faux quand ni la quantité ni le prix ne redonnent le total écrit (remise, autre colonne) : rien n'est changé. */
  ok: boolean;
}

/**
 * Un tableur affiche des valeurs arrondies : « 10 × 97,00 € = 931,20 € » cache une quantité de 9,6 ; « 9 × 576,65 € =
 * 5 189,82 € » cache un prix de 576,6467 €. Quand le total de la ligne est écrit, on retrouve la quantité (au millième)
 * ou le prix (au dix-millième) qui le redonne et dont l'arrondi est bien la valeur affichée.
 */
export function reconcileTotal(quantity: number | null, unitPrice: number | null, total: number | null, qDecimals = 0, pDecimals = 2): Reconciled {
  if (total === null) return { quantity, unit_price: unitPrice, ok: true };
  const same = (q: number, p: number) => Math.abs(roundTo(q * p, 2) - total) < 0.005;
  if (quantity !== null && quantity !== 0 && unitPrice === null) return { quantity, unit_price: roundTo(total / quantity, 4), ok: true };
  if ((quantity === null || quantity === 0) && unitPrice !== null && unitPrice !== 0) return { quantity: roundTo(total / unitPrice, 3), unit_price: unitPrice, ok: true };
  if (quantity === null || unitPrice === null || quantity === 0 || unitPrice === 0) return { quantity, unit_price: unitPrice, ok: total === 0 || quantity === null || unitPrice === null };
  if (same(quantity, unitPrice)) return { quantity, unit_price: unitPrice, ok: true };
  // La valeur exacte est à un cran ou deux de la division, à cause de l'arrondi du total lui-même.
  const steps = [0, -1, 1, -2, 2, -3, 3];
  const q0 = roundTo(total / unitPrice, 3);
  for (const d of steps) {
    const q = roundTo(q0 + d / 1000, 3);
    if (roundTo(q, Math.min(qDecimals, 3)) === quantity && same(q, unitPrice)) return { quantity: q, unit_price: unitPrice, ok: true };
  }
  const p0 = roundTo(total / quantity, 4);
  for (const d of steps) {
    const p = roundTo(p0 + d / 10000, 4);
    if (roundTo(p, Math.min(pDecimals, 4)) === unitPrice && same(quantity, p)) return { quantity, unit_price: p, ok: true };
  }
  return { quantity, unit_price: unitPrice, ok: false };
}
