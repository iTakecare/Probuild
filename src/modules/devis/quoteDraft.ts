/**
 * Lignes de l'aperçu d'import, sans dépendance (testé par quoteDraft.test.mjs) :
 *  - contrôles d'une ligne (quantité manquante, unité absente ou inhabituelle) ;
 *  - brouillon rédigé par l'assistant depuis des notes de visite (service /voice/v1/devis) : ses postes deviennent des
 *    lignes d'aperçu, et une correction demandée en une phrase s'applique au brouillon en cours.
 *
 * Origine du prix d'une ligne, toujours visible dans l'aperçu :
 *  - « bibliothèque » : la ligne est rapprochée d'un poste de la bibliothèque et n'a pas de prix propre ;
 *  - « estimation à vérifier » : prix proposé par l'assistant (`price_source: "estimate"`). Il n'entre dans le devis
 *    que si l'utilisateur le retient ou le corrige ; sinon le poste est créé sans prix ;
 *  - « à chiffrer » : aucun prix ;
 *  - prix dit dans les notes, saisi dans l'aperçu, ou lu dans le fichier importé : prix de l'utilisateur.
 */
import type { ImportRow } from "./types";

// ----- Contrôles d'une ligne (§ 3.5) -----

const UNITS = new Set(["m", "m²", "m³", "mct", "ml", "mc", "pce", "pc", "p", "st", "u", "h", "j", "kg", "t", "l", "ff", "fft", "ft", "forfait", "ens", "sog", "pg", "qp", "qf", "vh", "tp"]);
export const normalizeUnit = (raw: string) => {
  const u = raw.trim().toLowerCase().replace(/\.$/, "");
  if (u === "m2" || u === "m^2") return "m²";
  if (u === "m3" || u === "m^3") return "m³";
  return u;
};

/** Anomalies de quantité et d'unité d'une ligne. */
export function rowIssues(row: { quantity: number | null; unit: string }): string[] {
  const issues: string[] = [];
  if (row.quantity === null || row.quantity === 0) issues.push("quantity");
  if (!row.unit) issues.push("unit");
  else if (!UNITS.has(row.unit)) issues.push("oddUnit");
  return issues;
}
const CHECKED = new Set(["quantity", "unit", "oddUnit"]);
/** Anomalies d'une ligne après une correction : celles de quantité et d'unité sont refaites, les autres gardées. */
const recheck = (row: ImportRow, drop: string[] = []): string[] => [...rowIssues(row), ...row.issues.filter((i) => !CHECKED.has(i) && !drop.includes(i))];

// ----- Origine du prix -----

export type PriceOrigin = "library" | "estimate" | "none" | "own";

export function priceOrigin(row: ImportRow, inLibrary: (id: string) => boolean): PriceOrigin {
  if (row.price_source === "estimate" && row.unit_price !== null) return "estimate";
  if (row.unit_price !== null) return "own";
  return row.library_item_id && inLibrary(row.library_item_id) ? "library" : "none";
}

/** Ce qui est à vérifier sur une ligne : ses anomalies, et son prix quand il est estimé. */
export const rowFlags = (row: ImportRow): string[] => (row.price_source === "estimate" && row.unit_price !== null ? [...row.issues, "estimate"] : row.issues);

export function priceCounts(rows: ImportRow[], inLibrary: (id: string) => boolean): Record<PriceOrigin, number> {
  const counts: Record<PriceOrigin, number> = { library: 0, estimate: 0, none: 0, own: 0 };
  for (const r of rows) counts[priceOrigin(r, inLibrary)]++;
  return counts;
}

// ----- Brouillon de l'assistant -----

/** Poste proposé par le service (deploy/supabase/voice/devis.mjs). */
export interface DraftLine {
  lot: string;
  label: string;
  description: string;
  unit: string;
  quantity: number | null;
  /** Quantité qui ne figure pas telle quelle dans les notes : calculée par l'assistant. */
  quantity_check?: boolean;
  library_item_id: string | null;
  /** Prix unitaire dit dans les notes. */
  said_price: number | null;
  /** Prix unitaire proposé par l'assistant, faute de poste de bibliothèque. */
  estimated_price: number | null;
  /** Poste que les notes ne citent pas. */
  suggested: boolean;
}

/** Modification d'une ligne du brouillon en cours (index à partir de 0). */
export interface DraftChange {
  line: number;
  remove?: boolean;
  lot?: string;
  label?: string;
  description?: string;
  unit?: string;
  quantity?: number;
  quantity_check?: boolean;
  said_price?: number;
}

export interface DraftResult {
  lines: DraftLine[];
  changes: DraftChange[];
  remarks: string;
}

export interface DraftContext {
  /** Le poste de bibliothèque existe et est actif. */
  inLibrary: (id: string) => boolean;
  /** Rapprochement par le libellé, quand l'assistant n'a pas désigné de poste. */
  match: (row: { ref: string; label: string }) => { id: string } | null;
}

const price = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);
const quantityOf = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

function draftRow(line: DraftLine, ctx: DraftContext): ImportRow {
  const label = text(line.label);
  const fromModel = line.library_item_id && ctx.inLibrary(line.library_item_id) ? line.library_item_id : null;
  const library = fromModel ?? ctx.match({ ref: "", label })?.id ?? null;
  const said = price(line.said_price);
  const estimate = price(line.estimated_price);
  const quantity = quantityOf(line.quantity);
  const unit = normalizeUnit(text(line.unit));
  const row: ImportRow = {
    ref: "",
    label,
    unit: unit || "pce",
    quantity,
    // Prix dit d'abord ; sinon la bibliothèque (prix laissé vide : celui du poste, porté à la classe du chantier) ;
    // sinon l'estimation de l'assistant, marquée comme telle.
    unit_price: said ?? (library ? null : estimate),
    description: text(line.description),
    lot: text(line.lot),
    issues: [...rowIssues({ quantity, unit }), ...(line.quantity_check && quantity !== null ? ["calc"] : [])],
    library_item_id: library,
    drafted: true,
  };
  if (said !== null) row.price_source = "said";
  else if (!library && estimate !== null) row.price_source = "estimate";
  if (line.suggested === true) {
    // Une suggestion n'entre dans le devis que si l'utilisateur la coche.
    row.suggested = true;
    row.skip = true;
  }
  return row;
}

/** Postes proposés → lignes d'aperçu. Les suggestions viennent en dernier, décochées. */
export function draftRows(lines: DraftLine[], ctx: DraftContext): ImportRow[] {
  const rows = (Array.isArray(lines) ? lines : []).filter((l) => l && text(l.label)).map((l) => draftRow(l, ctx));
  return [...rows.filter((r) => !r.suggested), ...rows.filter((r) => r.suggested)];
}

/** Ce que le service doit voir du brouillon en cours pour le corriger (les prix restent ici). */
export const draftPayload = (rows: ImportRow[]) => rows.map((r) => ({ lot: r.lot, label: r.label, description: r.description, unit: r.unit, quantity: r.quantity, removed: !!r.skip && !r.suggested }));

/**
 * Applique une correction au brouillon en cours. Une ligne retirée reste visible, décochée ; une ligne modifiée garde
 * sa coche (une suggestion décochée le reste) ; les postes ajoutés se rangent à la fin de leur lot (ou avant les
 * suggestions). Les prix déjà là ne bougent que si un prix a été dit.
 */
export function applyDraft(rows: ImportRow[], result: Pick<DraftResult, "lines" | "changes">, ctx: DraftContext): ImportRow[] {
  const next = rows.map((r) => ({ ...r, issues: [...r.issues] }));
  for (const c of result.changes ?? []) {
    const row = next[c.line];
    if (!row) continue;
    if (c.remove) {
      row.skip = true;
      continue;
    }
    if (c.lot) row.lot = c.lot;
    if (c.label) row.label = c.label;
    if (c.description !== undefined) row.description = c.description;
    if (c.unit) row.unit = normalizeUnit(c.unit);
    const drop: string[] = [];
    if (c.quantity !== undefined && quantityOf(c.quantity) !== null) {
      row.quantity = c.quantity;
      drop.push("calc", "total");
    }
    if (price(c.said_price) !== null) {
      row.unit_price = c.said_price!;
      row.price_source = "said";
      drop.push("total");
    }
    row.issues = recheck(row, drop);
    if (c.quantity !== undefined && c.quantity_check) row.issues.push("calc");
  }
  for (const added of draftRows(result.lines ?? [], ctx)) {
    const lot = added.lot.trim().toLowerCase();
    let at = -1;
    next.forEach((r, i) => {
      if (!r.suggested && r.lot.trim().toLowerCase() === lot) at = i;
    });
    if (at < 0) {
      const firstSuggestion = next.findIndex((r) => r.suggested);
      at = (firstSuggestion < 0 ? next.length : firstSuggestion) - 1;
    }
    next.splice(at + 1, 0, added);
  }
  return next;
}

/** Correction à la main dans l'aperçu : un prix saisi remplace une estimation, une quantité saisie n'est plus « calculée ». */
export function editRow(row: ImportRow, patch: { label: string; description: string; lot: string; unit: string; quantity: number | null; unit_price: number | null }): ImportRow {
  const next: ImportRow = { ...row, label: patch.label.trim() || row.label, description: patch.description.trim(), lot: patch.lot.trim(), unit: normalizeUnit(patch.unit) || row.unit, quantity: patch.quantity };
  const drop: string[] = [];
  if (patch.quantity !== row.quantity) drop.push("calc", "total");
  if (next.description) drop.push("description");
  if (patch.unit_price !== row.unit_price) {
    next.unit_price = patch.unit_price;
    drop.push("total");
    if (patch.unit_price === null) delete next.price_source;
    else next.price_source = "manual";
  }
  next.issues = recheck(next, drop);
  return next;
}

/** L'utilisateur retient le prix estimé : il devient son prix. */
export const keepEstimate = (row: ImportRow): ImportRow => (row.price_source === "estimate" ? { ...row, price_source: "manual" } : row);

/** Choix d'un poste de bibliothèque dans l'aperçu : son prix remplace une estimation. */
export function linkLibrary(row: ImportRow, libraryItemId: string | null): ImportRow {
  const next: ImportRow = { ...row, library_item_id: libraryItemId };
  if (libraryItemId && row.price_source === "estimate") {
    next.unit_price = null;
    delete next.price_source;
  }
  return next;
}
