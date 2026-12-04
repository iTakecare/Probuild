/**
 * Calculs du devis, sans accès aux données ni à l'affichage : totaux, TVA, marge, classe de prix, photographie
 * d'une version et comparaison de deux versions.
 *
 * Règle des totaux (la même que la vue SQL `project_totals`) : seuls comptent les postes « feuilles » de type
 * « item ». Un poste qui a des sous-postes vaut la somme de ses sous-postes ; un texte ne vaut rien ; une option
 * est chiffrée à part et n'entre pas dans le total.
 */
import { itemTitle, type Item, type ItemMeasure, type Lot, type MeasureRow, type Partner, type PriceRegion, type Project } from "@/domain/types";
import type { QuoteSnapshot, SnapshotLine, SnapshotLot, VatLine } from "./types";

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Nombre saisi à la belge (« 1 250,50 ») ou à l'anglaise ; null si ce n'est pas un nombre. */
export function parseNumber(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  let s = raw.replace(/[\s  €%]/g, "");
  if (!s) return null;
  if (s.includes(",") && s.includes(".")) s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else s = s.replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

// ----- Arbre lots → postes → sous-postes -----

export interface ItemNode {
  item: Item;
  children: Item[];
  /** Total de vente HT (somme des sous-postes s'il y en a) */
  sale: number;
  /** Coût budgété HT */
  cost: number;
}
export interface LotNode {
  lot: Lot;
  nodes: ItemNode[];
  sale: number;
  cost: number;
  /** Total des options du lot (hors total) */
  options: number;
}

const byPosition = (a: { position: number; id: string }, b: { position: number; id: string }) => a.position - b.position || a.id.localeCompare(b.id);
export const lineSale = (i: Pick<Item, "quantity" | "unit_price">) => round2(num(i.quantity) * num(i.unit_price));
export const lineCost = (i: Pick<Item, "quantity" | "cost_price">) => round2(num(i.quantity) * num(i.cost_price));

/** Le poste compte-t-il dans le total ? (type « item », sans sous-poste : la règle de la vue SQL project_totals) */
const counts = (i: Item, hasChildren: boolean) => i.kind === "item" && !hasChildren;

export function buildTree(lots: Lot[], items: Item[]): LotNode[] {
  const children = new Map<string, Item[]>();
  for (const i of items) if (i.parent_id) children.set(i.parent_id, [...(children.get(i.parent_id) ?? []), i]);
  return lots
    .slice()
    .sort(byPosition)
    .map((lot) => {
      const nodes = items
        .filter((i) => i.lot_id === lot.id && !i.parent_id)
        .sort(byPosition)
        .map((item) => {
          const kids = (children.get(item.id) ?? []).slice().sort(byPosition);
          // Un poste qui a des sous-postes vaut la somme de ses sous-postes chiffrés.
          const leaves = kids.length ? kids.filter((k) => k.kind === "item") : item.kind === "text" ? [] : [item];
          return { item, children: kids, sale: round2(leaves.reduce((s, l) => s + lineSale(l), 0)), cost: round2(leaves.reduce((s, l) => s + lineCost(l), 0)) };
        });
      // Même règle que la vue SQL project_totals : les postes « item » sans sous-poste, où qu'ils soient.
      const inTotal = nodes.filter((n) => n.children.length > 0 || n.item.kind === "item");
      return {
        lot,
        nodes,
        sale: round2(inTotal.reduce((s, n) => s + n.sale, 0)),
        cost: round2(inTotal.reduce((s, n) => s + n.cost, 0)),
        options: round2(nodes.filter((n) => n.item.kind === "option" && !n.children.length).reduce((s, n) => s + n.sale, 0)),
      };
    });
}

/** Marge sur prix de vente, en % ; null si le prix de vente est nul. */
export const marginPct = (sale: number, cost: number): number | null => (sale > 0 ? ((sale - cost) / sale) * 100 : null);
/** Prix de vente unitaire qui donne la marge voulue sur un coût (marge sur vente, < 100 %). */
export const priceForMargin = (cost: number, margin: number): number | null => (margin < 100 && cost > 0 ? round2(cost / (1 - margin / 100)) : null);

/** TVA par taux, sur les postes qui comptent dans le total. */
export function vatBreakdown(items: Item[], defaultRate: number, reverseCharge = false): VatLine[] {
  const parents = new Set(items.filter((i) => i.parent_id).map((i) => i.parent_id!));
  const bases = new Map<number, number>();
  for (const i of items) {
    if (!counts(i, parents.has(i.id))) continue;
    const rate = reverseCharge ? 0 : i.vat_rate === null || i.vat_rate === undefined ? num(defaultRate) : num(i.vat_rate);
    bases.set(rate, (bases.get(rate) ?? 0) + lineSale(i));
  }
  return [...bases.entries()].sort((a, b) => a[0] - b[0]).map(([rate, base]) => ({ rate, base: round2(base), vat: round2((base * rate) / 100) }));
}

export interface Totals {
  sale: number;
  cost: number;
  margin: number | null;
  options: number;
  vat: VatLine[];
  totalVat: number;
  totalIncl: number;
}
export function totals(tree: LotNode[], items: Item[], project: Pick<Project, "default_vat_rate" | "reverse_charge">): Totals {
  const sale = round2(tree.reduce((s, l) => s + l.sale, 0));
  const cost = round2(tree.reduce((s, l) => s + l.cost, 0));
  const vat = vatBreakdown(items, num(project.default_vat_rate), project.reverse_charge);
  const totalVat = round2(vat.reduce((s, v) => s + v.vat, 0));
  return { sale, cost, margin: marginPct(sale, cost), options: round2(tree.reduce((s, l) => s + l.options, 0)), vat, totalVat, totalIncl: round2(sale + totalVat) };
}

// ----- Classe de prix (§ 3.4 et 3.7) -----

export interface PriceClass {
  region: number;
  workType: number;
  accessPct: number;
  urgencyPct: number;
  /** Produit de tous les coefficients et majorations */
  factor: number;
}
export function priceClass(project: Pick<Project, "region_id" | "work_type_id" | "surcharge_access_pct" | "surcharge_urgency_pct">, regions: PriceRegion[], workTypes: PriceRegion[]): PriceClass {
  const region = num(regions.find((r) => r.id === project.region_id)?.coefficient ?? 1) || 1;
  const workType = num(workTypes.find((w) => w.id === project.work_type_id)?.coefficient ?? 1) || 1;
  const accessPct = num(project.surcharge_access_pct);
  const urgencyPct = num(project.surcharge_urgency_pct);
  return { region, workType, accessPct, urgencyPct, factor: region * workType * (1 + accessPct / 100) * (1 + urgencyPct / 100) };
}
/** Prix de vente d'un poste de bibliothèque sur ce chantier. */
export const classPrice = (basePrice: number, pc: PriceClass) => round2(num(basePrice) * pc.factor);
/** Prix de base à inscrire en bibliothèque pour un prix constaté sur ce chantier. */
export const basePriceFrom = (unitPrice: number, pc: PriceClass) => (pc.factor > 0 ? round2(num(unitPrice) / pc.factor) : round2(num(unitPrice)));

// ----- Photographie d'une version de devis -----

const description = (i: Item) => [i.spec_description, i.spec_included && `Inclus : ${i.spec_included}`, i.spec_excluded && `Exclus : ${i.spec_excluded}`].filter(Boolean).join("\n");

const snapLine = (i: Item, total: number, defaultRate: number, reverseCharge: boolean, code: string): SnapshotLine => ({
  id: i.id,
  parent_id: i.parent_id,
  kind: i.kind,
  code,
  source_ref: i.source_ref,
  label: itemTitle(i),
  unit: i.unit,
  quantity: num(i.quantity),
  unit_price: num(i.unit_price),
  vat_rate: reverseCharge ? 0 : i.vat_rate === null || i.vat_rate === undefined ? num(defaultRate) : num(i.vat_rate),
  total,
  description: description(i),
});

/**
 * Fige la structure du chantier : ce que le client reçoit. Aucun coût, aucune marge.
 * `codeOf` choisit le code affiché (nomenclature maison ou CCTB).
 */
export function buildSnapshot(project: Project, client: Partner | null, lots: Lot[], items: Item[], takenAt: string, codeOf: (i: Item) => string = (i) => i.code || i.source_ref): QuoteSnapshot {
  const tree = buildTree(lots, items);
  const rate = num(project.default_vat_rate);
  const rc = !!project.reverse_charge;
  const outLots: SnapshotLot[] = [];
  const options: SnapshotLine[] = [];
  for (const l of tree) {
    const lines: SnapshotLine[] = [];
    for (const n of l.nodes) {
      const target = n.item.kind === "option" ? options : lines;
      target.push(snapLine(n.item, n.sale, rate, rc, codeOf(n.item)));
      for (const c of n.children) target.push(snapLine(c, c.kind === "text" ? 0 : lineSale(c), rate, rc, codeOf(c)));
    }
    if (lines.length) outLots.push({ id: l.lot.id, code: l.lot.code, name: l.lot.name, total: l.sale, lines });
  }
  const tot = totals(tree, items, project);
  return {
    taken_at: takenAt,
    project: { code: project.code, name: project.name, address: project.address, postal_code: project.postal_code, city: project.city, reverse_charge: rc },
    client: client ? { name: client.name, contact_name: client.contact_name, address: client.address, postal_code: client.postal_code, city: client.city, vat: client.vat, email: client.email } : null,
    lots: outLots,
    options,
    vat: tot.vat,
    total_excl: tot.sale,
    total_vat: tot.totalVat,
    total_incl: tot.totalIncl,
  };
}

// ----- Comparaison de deux versions -----

export interface DiffLine {
  change: "added" | "removed" | "changed";
  lot: string;
  code: string;
  label: string;
  before: { quantity: number; unit_price: number; total: number } | null;
  after: { quantity: number; unit_price: number; total: number } | null;
  /** Écart de total HT (après − avant) */
  delta: number;
}
export interface QuoteDiff {
  lines: DiffLine[];
  delta: number;
}

/** Ce qui a changé de la version `a` (ancienne) à la version `b` (nouvelle), poste par poste. */
export function diffSnapshots(a: QuoteSnapshot, b: QuoteSnapshot): QuoteDiff {
  const flat = (s: QuoteSnapshot) => {
    const m = new Map<string, { lot: string; line: SnapshotLine }>();
    const parents = new Set<string>();
    for (const l of s.lots) for (const line of l.lines) if (line.parent_id) parents.add(line.parent_id);
    for (const l of s.lots) for (const line of l.lines) if (line.kind === "item" && !parents.has(line.id)) m.set(line.id, { lot: l.name, line });
    return m;
  };
  const before = flat(a);
  const after = flat(b);
  const lines: DiffLine[] = [];
  const pick = (l: SnapshotLine) => ({ quantity: l.quantity, unit_price: l.unit_price, total: l.total });
  for (const [id, x] of after) {
    const old = before.get(id);
    if (!old) lines.push({ change: "added", lot: x.lot, code: x.line.code, label: x.line.label, before: null, after: pick(x.line), delta: x.line.total });
    else if (old.line.quantity !== x.line.quantity || old.line.unit_price !== x.line.unit_price || old.line.label !== x.line.label)
      lines.push({ change: "changed", lot: x.lot, code: x.line.code, label: x.line.label, before: pick(old.line), after: pick(x.line), delta: round2(x.line.total - old.line.total) });
  }
  for (const [id, x] of before) if (!after.has(id)) lines.push({ change: "removed", lot: x.lot, code: x.line.code, label: x.line.label, before: pick(x.line), after: null, delta: -x.line.total });
  return { lines, delta: round2(b.total_excl - a.total_excl) };
}

// ----- Rapprochement avec la bibliothèque (import d'un métré, § 3.5) -----

const words = (s: string) =>
  new Set(
    s
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 2),
  );

/** Poste de bibliothèque le plus proche : même code, sinon libellé le plus ressemblant (au moins la moitié des mots en commun). */
export function matchLibrary<T extends { id: string; code: string; cctb_code?: string; label: string }>(row: { ref: string; label: string }, library: T[]): T | null {
  const ref = row.ref.trim().toLowerCase();
  if (ref) {
    const same = library.find((l) => l.code.trim().toLowerCase() === ref || (l.cctb_code ?? "").trim().toLowerCase() === ref);
    if (same) return same;
  }
  const a = words(row.label);
  if (!a.size) return null;
  let best: T | null = null;
  let bestScore = 0;
  for (const l of library) {
    const b = words(l.label);
    if (!b.size) continue;
    let common = 0;
    for (const w of a) if (b.has(w)) common++;
    const score = common / Math.max(a.size, b.size);
    if (score > bestScore) {
      best = l;
      bestScore = score;
    }
  }
  return bestScore >= 0.5 ? best : null;
}

// ----- Métré d'un poste : la quantité détaillée ligne par ligne -----

/** Valeur d'une ligne de métré : nombre × dimensions renseignées. Sans dimension, le nombre seul. En moins : une baie à déduire. */
export function measureRowValue(r: MeasureRow): number {
  const dims = [r.a, r.b, r.c].filter((d): d is number => d !== null && d !== undefined && Number.isFinite(Number(d)));
  if (dims.length === 0 && (r.count === null || r.count === undefined)) return 0;
  const value = dims.reduce((p, d) => p * Number(d), Number(r.count ?? 1));
  return r.minus ? -value : value;
}
/** Quantité que donne un métré, arrondie au centième. */
export const measureTotal = (m: ItemMeasure | null | undefined) => round2((m?.rows ?? []).reduce((sum, r) => sum + measureRowValue(r), 0));
