/** Calculs du suivi : fonctions pures (essais : calc.check.ts). */

export interface ItemLike {
  id: string;
  parent_id: string | null;
  kind: string;
  quantity: number;
  unit_price: number;
  progress_pct: number;
}
export interface LineLike {
  item_id: string;
  previous_pct: number;
  declared_pct: number;
  validated_pct: number | null;
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Postes sur lesquels on déclare un avancement : les postes « feuilles » (pas un titre, pas un poste détaillé en sous-postes). */
export function billableItems<T extends ItemLike>(items: T[]): T[] {
  const parents = new Set(items.map((i) => i.parent_id).filter(Boolean));
  return items.filter((i) => i.kind === "item" && !parents.has(i.id));
}

export const itemTotal = (i: { quantity: number; unit_price: number }) => round2(Number(i.quantity) * Number(i.unit_price));

/** Pourcentage retenu d'une ligne : le validé s'il existe, sinon le déclaré. */
export const retainedPct = (l: LineLike) => Number(l.validated_pct ?? l.declared_pct);

/** Montant de la période pour une ligne : (cumul retenu − cumul précédent) × total du poste. Négatif si l'avancement est revu à la baisse. */
export function lineAmount(l: LineLike, item: { quantity: number; unit_price: number } | undefined): number {
  if (!item) return 0;
  return round2(((retainedPct(l) - Number(l.previous_pct)) / 100) * itemTotal(item));
}

export interface StatementTotals {
  /** Montant de la période, à facturer hors TVA */
  period: number;
  /** Cumul des travaux exécutés après cet état, sur les postes de l'état */
  cumulative: number;
  /** Total des postes de l'état */
  base: number;
}

export function statementTotals(lines: LineLike[], items: Map<string, { quantity: number; unit_price: number }>): StatementTotals {
  let period = 0;
  let cumulative = 0;
  let base = 0;
  for (const l of lines) {
    const item = items.get(l.item_id);
    if (!item) continue;
    period += lineAmount(l, item);
    cumulative += (retainedPct(l) / 100) * itemTotal(item);
    base += itemTotal(item);
  }
  return { period: round2(period), cumulative: round2(cumulative), base: round2(base) };
}

/** Avancement global d'un chantier, pondéré par le montant des postes (0 à 100). */
export function overallProgress(items: ItemLike[]): number {
  const list = billableItems(items);
  const total = list.reduce((s, i) => s + itemTotal(i), 0);
  if (!total) return 0;
  return round2((list.reduce((s, i) => s + (itemTotal(i) * Number(i.progress_pct)) / 100, 0) / total) * 100);
}

/** Heures entre une arrivée et un départ (0 tant que le départ manque). */
export function hoursBetween(checkIn: string, checkOut: string | null): number {
  if (!checkOut) return 0;
  return Math.max(0, round2((new Date(checkOut).getTime() - new Date(checkIn).getTime()) / 3_600_000));
}

/** Une check-list est complète quand chaque point est coché et que chaque photo obligatoire est jointe. */
export function checklistState(answers: { done: boolean; photo_required: boolean; document_id?: string | null }[]): { done: number; total: number; missingPhotos: number; complete: boolean } {
  const total = answers.length;
  const done = answers.filter((a) => a.done).length;
  const missingPhotos = answers.filter((a) => a.photo_required && !a.document_id).length;
  return { done, total, missingPhotos, complete: total > 0 && done === total && missingPhotos === 0 };
}

/** Date prévue de la réception définitive : un an après la provisoire (usage en Belgique, modifiable au PV). */
export function finalReceptionDue(provisional: string, months = 12): string {
  const y = Number(provisional.slice(0, 4));
  const m = Number(provisional.slice(5, 7)) - 1 + months;
  const day = Number(provisional.slice(8, 10));
  // Fin de mois : un 30 novembre plus trois mois donne le 28 février, pas le 2 mars.
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(day, last))).toISOString().slice(0, 10);
}

/** Une réserve est en retard si son échéance est passée et qu'elle n'est ni corrigée ni levée. */
export const reserveOverdue = (r: { status: string; due_date: string | null }, today: string) => !!r.due_date && r.due_date < today && (r.status === "open" || r.status === "assigned");
