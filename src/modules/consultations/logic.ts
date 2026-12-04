/** Calculs purs du module Consultations : offre en vigueur, comparatif, relances, conformité. Aucune requête ici. */
import { itemTitle, type Item } from "@/domain/types";
import type { DocumentRequirement, PartnerDocument, Tender, TenderInvitation, TenderItem, TenderOffer, TenderOfferItem } from "./types";

const n = (v: number | string | null | undefined) => (v === null || v === undefined || v === "" ? null : Number(v));

/**
 * Offre en vigueur d'une invitation : la dernière version remise, hors demandes de modification en attente ou refusées
 * et hors versions remplacées (même règle que la fonction SQL consultations_current_offer).
 */
export function currentOffer(offers: TenderOffer[], invitationId: string): TenderOffer | null {
  const mine = offers.filter((o) => o.invitation_id === invitationId);
  const valid = mine.filter((o) => {
    if (o.status === "submitted" || o.status === "late" || o.status === "accepted") return true;
    if (o.status !== "rejected") return false;
    if (!o.replaces_offer_id) return true;
    return mine.find((r) => r.id === o.replaces_offer_id)?.status === "replaced";
  });
  return valid.sort((a, b) => b.version - a.version)[0] ?? null;
}

export const pendingChange = (offers: TenderOffer[], invitationId: string) =>
  offers.filter((o) => o.invitation_id === invitationId && o.status === "change_requested").sort((a, b) => b.version - a.version)[0] ?? null;

export interface ComparisonCell {
  unitPrice: number | null;
  amount: number | null;
  notQuoted: boolean;
  remark: string;
  quantityIssue: string;
  variantLabel: string;
  variantUnitPrice: number | null;
  /** Meilleur prix de la ligne parmi les offres en vigueur */
  lowest: boolean;
  /** Écart avec le moins-disant de la ligne, en % */
  gapPct: number | null;
}

export interface ComparisonRow {
  item: TenderItem;
  /** Coût budgété et prix de vente du poste du devis (interne uniquement) */
  budgetUnit: number | null;
  saleUnit: number | null;
  cells: Record<string, ComparisonCell>;
  min: number | null;
  max: number | null;
}

export interface ComparisonColumn {
  offer: TenderOffer;
  invitation: TenderInvitation;
  /** Total HT de l'offre (prix × quantités, moins la remise globale) */
  total: number;
  quotedCount: number;
  missingCount: number;
  /** Écart avec le coût budgété des postes chiffrés, en % (positif = plus cher que le budget) */
  vsBudgetPct: number | null;
  /** Marge qui en résulte sur les postes chiffrés, en % du prix de vente */
  marginPct: number | null;
  lowestTotal: boolean;
  complete: boolean;
}

export interface Comparison {
  columns: ComparisonColumn[];
  rows: ComparisonRow[];
  budgetTotal: number | null;
  saleTotal: number | null;
  /** Prix d'achat maximal qui préserve la marge visée (§ 4.2), si une marge est fixée et le prix de vente connu */
  maxPurchase: number | null;
}

export function buildComparison(tender: Tender, tenderItems: TenderItem[], invitations: TenderInvitation[], offers: TenderOffer[], offerItems: TenderOfferItem[], projectItems: Item[]): Comparison {
  const itemById = new Map(projectItems.map((i) => [i.id, i]));
  const current = invitations.map((inv) => ({ inv, offer: currentOffer(offers, inv.id) })).filter((x): x is { inv: TenderInvitation; offer: TenderOffer } => !!x.offer);
  const linesOf = (offerId: string) => offerItems.filter((oi) => oi.offer_id === offerId);

  const rows: ComparisonRow[] = tenderItems
    .slice()
    .sort((a, b) => a.position - b.position || a.code.localeCompare(b.code))
    .map((item) => {
      const src = item.item_id ? itemById.get(item.item_id) : undefined;
      const cells: Record<string, ComparisonCell> = {};
      const prices: number[] = [];
      for (const { offer } of current) {
        const line = linesOf(offer.id).find((l) => l.tender_item_id === item.id);
        const unitPrice = line && !line.not_quoted ? n(line.unit_price) : null;
        if (unitPrice !== null) prices.push(unitPrice);
        cells[offer.id] = {
          unitPrice,
          amount: unitPrice === null ? null : unitPrice * Number(item.quantity),
          notQuoted: unitPrice === null,
          remark: line?.remark ?? "",
          quantityIssue: line?.quantity_issue ?? "",
          variantLabel: line?.variant_label ?? "",
          variantUnitPrice: n(line?.variant_unit_price),
          lowest: false,
          gapPct: null,
        };
      }
      const min = prices.length ? Math.min(...prices) : null;
      const max = prices.length ? Math.max(...prices) : null;
      for (const c of Object.values(cells)) {
        if (c.unitPrice === null || min === null) continue;
        c.lowest = prices.length > 1 && c.unitPrice === min;
        c.gapPct = min > 0 ? ((c.unitPrice - min) / min) * 100 : null;
      }
      return { item, budgetUnit: n(item.budget_cost_before) ?? (src ? n(src.cost_price) : null), saleUnit: src ? n(src.unit_price) : null, cells, min, max };
    });

  const sum = (pick: (r: ComparisonRow) => number | null) => {
    let total = 0;
    let any = false;
    for (const r of rows) {
      const v = pick(r);
      if (v !== null) {
        total += v * Number(r.item.quantity);
        any = true;
      }
    }
    return any ? total : null;
  };
  const budgetTotal = sum((r) => r.budgetUnit);
  const saleTotal = sum((r) => r.saleUnit);

  const columns: ComparisonColumn[] = current.map(({ inv, offer }) => {
    let quoted = 0;
    let budgetOnQuoted = 0;
    let saleOnQuoted = 0;
    let amountOnQuoted = 0;
    let budgetKnown = true;
    let saleKnown = true;
    for (const r of rows) {
      const c = r.cells[offer.id];
      if (!c || c.amount === null) continue;
      quoted++;
      amountOnQuoted += c.amount;
      if (r.budgetUnit === null) budgetKnown = false;
      else budgetOnQuoted += r.budgetUnit * Number(r.item.quantity);
      if (r.saleUnit === null) saleKnown = false;
      else saleOnQuoted += r.saleUnit * Number(r.item.quantity);
    }
    const total = amountOnQuoted - Number(offer.global_discount || 0);
    return {
      offer,
      invitation: inv,
      total,
      quotedCount: quoted,
      missingCount: rows.length - quoted,
      vsBudgetPct: quoted && budgetKnown && budgetOnQuoted > 0 ? ((total - budgetOnQuoted) / budgetOnQuoted) * 100 : null,
      marginPct: quoted && saleKnown && saleOnQuoted > 0 ? ((saleOnQuoted - total) / saleOnQuoted) * 100 : null,
      lowestTotal: false,
      complete: quoted === rows.length,
    };
  });
  // Le moins-disant ne se désigne qu'entre offres complètes : une offre partielle est toujours « moins chère ».
  const complete = columns.filter((c) => c.complete);
  if (complete.length > 1) {
    const best = Math.min(...complete.map((c) => c.total));
    for (const c of complete) c.lowestTotal = c.total === best;
  }
  columns.sort((a, b) => Number(b.complete) - Number(a.complete) || a.total - b.total);

  const margin = n(tender.target_margin_pct);
  return { columns, rows, budgetTotal, saleTotal, maxPurchase: margin !== null && saleTotal !== null ? saleTotal * (1 - margin / 100) : null };
}

/** Une relance est due : invité sans réponse, consultation ouverte, et le rythme choisi est écoulé (§ 4.4). */
export function reminderDue(tender: Tender, inv: Pick<TenderInvitation, "status" | "sent_at" | "last_reminder_at">, now = new Date()): boolean {
  if (tender.status !== "sent" || !(inv.status === "invited" || inv.status === "viewed")) return false;
  const last = inv.last_reminder_at ?? inv.sent_at;
  if (!last) return false;
  const every = Math.max(1, Number(tender.reminder_every_days) || 1);
  return now.getTime() - new Date(last).getTime() >= every * 86_400_000;
}

export const isOverdue = (tender: Tender, now = new Date()) => tender.status === "sent" && !!tender.deadline && new Date(tender.deadline).getTime() < now.getTime();

export type ComplianceState = "ok" | "expiring" | "expired" | "missing" | "to_validate" | "waived";

/** État d'un document exigé : validé et en cours de validité, bientôt expiré (30 jours), expiré, à valider, manquant, dérogation. */
export function requirementState(req: DocumentRequirement, docs: PartnerDocument[], today: string, soonDays = 30): { state: ComplianceState; doc: PartnerDocument | null } {
  if (req.status === "waived") return { state: "waived", doc: null };
  const candidates = docs.filter((d) => d.partner_id === req.partner_id && d.kind === req.kind && d.status !== "refused");
  const doc =
    candidates.find((d) => d.id === req.partner_document_id) ??
    candidates.slice().sort((a, b) => (b.expires_at ?? "9999").localeCompare(a.expires_at ?? "9999"))[0] ??
    null;
  if (!doc) return { state: "missing", doc: null };
  if (doc.expires_at && doc.expires_at < today) return { state: "expired", doc };
  if (doc.status !== "validated") return { state: "to_validate", doc };
  if (doc.expires_at) {
    const limit = new Date(`${today}T00:00:00`);
    limit.setDate(limit.getDate() + soonDays);
    if (new Date(`${doc.expires_at}T00:00:00`) <= limit) return { state: "expiring", doc };
  }
  return { state: "ok", doc };
}

/** Cahier des charges d'un poste, mis à plat pour la copie figée envoyée aux consultés (§ 5.1). Jamais de prix. */
export function specText(item: Pick<Item, "spec_description" | "spec_materials" | "spec_standards" | "spec_execution" | "spec_included" | "spec_excluded" | "spec_interfaces">, labels: Record<string, string>): string {
  const parts: [string, string][] = [
    ["", item.spec_description],
    [labels.materials, item.spec_materials],
    [labels.standards, item.spec_standards],
    [labels.execution, item.spec_execution],
    [labels.included, item.spec_included],
    [labels.excluded, item.spec_excluded],
    [labels.interfaces, item.spec_interfaces],
  ];
  return parts
    .filter(([, v]) => (v ?? "").trim())
    .map(([k, v]) => (k ? `${k} : ${v.trim()}` : v.trim()))
    .join("\n");
}

export interface TenderableLine {
  item: Item;
  /** Ouvrage composé : titre de ses sous-postes, il ne se chiffre pas lui-même */
  group: boolean;
  child: boolean;
  /** Intitulé transmis aux consultés : un sous-poste rappelle son ouvrage */
  label: string;
}

/**
 * Postes d'un lot dans l'ordre du devis : les postes de premier niveau par position, chaque ouvrage composé suivi de ses sous-postes.
 * Un ouvrage qui a des sous-postes sert de titre ; ce sont ses sous-postes que l'on fait chiffrer. Les lignes de texte sont ignorées.
 */
export function tenderableLines(items: Item[], lotId: string): TenderableLine[] {
  const inLot = items.filter((i) => i.lot_id === lotId);
  const byPosition = (a: Item, b: Item) => a.position - b.position || a.code.localeCompare(b.code);
  const kids = (id: string) => inLot.filter((i) => i.parent_id === id && i.kind !== "text").sort(byPosition);
  const out: TenderableLine[] = [];
  for (const top of inLot.filter((i) => !i.parent_id).sort(byPosition)) {
    const children = kids(top.id);
    if (children.length > 0) {
      out.push({ item: top, group: true, child: false, label: itemTitle(top) });
      for (const c of children) out.push({ item: c, group: false, child: true, label: `${itemTitle(top)} : ${itemTitle(c)}` });
    } else if (top.kind !== "text") {
      out.push({ item: top, group: false, child: false, label: itemTitle(top) });
    }
  }
  return out;
}
