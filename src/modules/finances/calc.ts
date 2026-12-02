/**
 * Calculs du module Finances : fonctions pures, sans import, essayées par calc.test.mjs (node --test).
 * La base refait les mêmes calculs (totaux, numéro, communication structurée) : ce fichier sert l'écran,
 * les aperçus avant enregistrement, le PDF, l'export comptable et le fichier UBL.
 */

/** Arrondi au centime, demi vers l'extérieur (comme round() de PostgreSQL). */
export function round2(n: number): number {
  const s = n < 0 ? -1 : 1;
  return (s * Math.round((Math.abs(n) + 1e-9) * 100)) / 100;
}
const round4 = (n: number) => {
  const s = n < 0 ? -1 : 1;
  return (s * Math.round((Math.abs(n) + 1e-9) * 10000)) / 10000;
};
export const num = (v: unknown): number => {
  const n = typeof v === "number" ? v : Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

// ----- TVA et totaux -----
export interface CalcLine {
  quantity: number | string;
  unit_price: number | string;
  vat_rate: number | string;
}
export interface VatGroup {
  rate: number;
  base: number;
  vat: number;
}
export interface Totals {
  excl: number;
  vat: number;
  incl: number;
  groups: VatGroup[];
}

export const lineAmount = (l: CalcLine) => round2(num(l.quantity) * num(l.unit_price));

/** Bases et TVA par taux. La TVA se calcule sur le total de chaque taux, pas ligne par ligne. Autoliquidation : TVA nulle. */
export function vatBreakdown(lines: CalcLine[], reverseCharge = false): VatGroup[] {
  const by = new Map<number, number>();
  for (const l of lines) by.set(num(l.vat_rate), round2((by.get(num(l.vat_rate)) ?? 0) + lineAmount(l)));
  return [...by.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([rate, base]) => ({ rate, base, vat: reverseCharge ? 0 : round2((base * rate) / 100) }));
}

export function invoiceTotals(lines: CalcLine[], reverseCharge = false): Totals {
  const groups = vatBreakdown(lines, reverseCharge);
  const excl = round2(groups.reduce((s, g) => s + g.base, 0));
  const vat = round2(groups.reduce((s, g) => s + g.vat, 0));
  return { excl, vat, incl: round2(excl + vat), groups };
}

// ----- Communication structurée belge -----
/** +++AAS/NNNN/NNNCC+++ : année (2), série (1), numéro (7), contrôle modulo 97 (97 si le reste est nul). */
export function structuredCommunication(year: number, seriesDigit: number, n: number): string {
  const base = `${String(year % 100).padStart(2, "0")}${seriesDigit}${String(n).padStart(7, "0")}`;
  const mod = Number(BigInt(base) % 97n);
  const all = base + String(mod === 0 ? 97 : mod).padStart(2, "0");
  return `+++${all.slice(0, 3)}/${all.slice(3, 7)}/${all.slice(7)}+++`;
}
export function isValidStructuredCommunication(s: string): boolean {
  const d = s.replace(/\D/g, "");
  if (d.length !== 12) return false;
  const mod = Number(BigInt(d.slice(0, 10)) % 97n);
  return Number(d.slice(10)) === (mod === 0 ? 97 : mod);
}

// ----- Lignes proposées pour une facture -----
export interface DraftLine {
  item_id: string | null;
  lot_id: string | null;
  change_order_id: string | null;
  deducts_invoice_id: string | null;
  label: string;
  unit: string;
  quantity: number;
  unit_price: number;
  progress_pct: number | null;
  vat_rate: number;
  position: number;
}
const blank = (position: number): DraftLine => ({ item_id: null, lot_id: null, change_order_id: null, deducts_invoice_id: null, label: "", unit: "pce", quantity: 1, unit_price: 0, progress_pct: null, vat_rate: 21, position });

/** Acompte : un pourcentage du prix de vente. */
export function depositLine(saleExcl: number, pct: number, vatRate: number, label: string): DraftLine {
  return { ...blank(0), label, unit: "fft", quantity: 1, unit_price: round2((saleExcl * pct) / 100), vat_rate: vatRate };
}

export interface BillableItem {
  id: string;
  lot_id: string | null;
  label: string;
  quantity: number | string;
  unit_price: number | string;
  vat_rate: number | string;
}
/**
 * Facture de situation : pour chaque poste, la part d'avancement validée qui n'a pas encore été facturée.
 * `cumulative` : avancement validé cumulé par poste (%). `invoiced` : déjà facturé par poste (%).
 * La quantité de la ligne est la part facturée en %, le prix unitaire vaut 1 % du poste.
 */
export function progressLines(items: BillableItem[], cumulative: Record<string, number>, invoiced: Record<string, number>): DraftLine[] {
  const out: DraftLine[] = [];
  for (const it of items) {
    const cum = Math.min(100, Math.max(0, num(cumulative[it.id])));
    const done = Math.min(100, Math.max(0, num(invoiced[it.id])));
    const delta = round2(cum - done);
    const total = round2(num(it.quantity) * num(it.unit_price));
    if (delta <= 0 || total === 0) continue;
    out.push({ ...blank(out.length), item_id: it.id, lot_id: it.lot_id, label: it.label, unit: "%", quantity: delta, unit_price: round4(total / 100), progress_pct: cum, vat_rate: num(it.vat_rate) });
  }
  return out;
}
/** Facture finale : tout ce qui reste des postes (cumul porté à 100 %). */
export function finalLines(items: BillableItem[], invoiced: Record<string, number>): DraftLine[] {
  return progressLines(items, Object.fromEntries(items.map((i) => [i.id, 100])), invoiced);
}

/** Part d'un acompte à déduire : le reste de l'acompte, sans dépasser le montant de la facture. */
export function depositDeduction(depositExcl: number, alreadyDeducted: number, subtotalExcl: number): number {
  return round2(Math.max(0, Math.min(depositExcl - alreadyDeducted, subtotalExcl)));
}

// ----- Vue financière -----
export interface Financials {
  quote_total: number | string;
  change_orders_sale: number | string;
  budget_cost: number | string;
  change_orders_cost: number | string;
  committed_subcontractors: number | string;
  committed_materials: number | string;
  committed_labor?: number | string;
  supplier_invoiced: number | string;
  invoiced_excl?: number | string;
  collected_incl?: number | string;
  invoiced_incl?: number | string;
  overdue_incl?: number | string;
  supplier_due_incl?: number | string;
  change_orders_pending_sale?: number | string;
  actual_cost?: number | string;
}
export interface Margins {
  sale: number;
  plannedCost: number;
  plannedMargin: number;
  plannedMarginPct: number | null;
  committed: number;
  actualCost: number;
  actualMargin: number;
  actualMarginPct: number | null;
  invoiced: number;
  toInvoice: number;
  collected: number;
  outstanding: number;
  overrunPct: number | null;
}
const pct = (a: number, b: number) => (b === 0 ? null : round2((a / b) * 100));

/** Prix de vente = devis + avenants validés. Marge prévue = vente − coûts budgétés. Marge réelle = vente − coûts réels (§ 8.1). */
export function margins(f: Financials): Margins {
  const sale = round2(num(f.quote_total) + num(f.change_orders_sale));
  const plannedCost = round2(num(f.budget_cost) + num(f.change_orders_cost));
  const committed = round2(num(f.committed_subcontractors) + num(f.committed_materials) + num(f.committed_labor));
  const actualCost = f.actual_cost === undefined ? Math.max(committed, num(f.supplier_invoiced)) : num(f.actual_cost);
  const invoiced = num(f.invoiced_excl);
  const invoicedIncl = num(f.invoiced_incl);
  return {
    sale,
    plannedCost,
    plannedMargin: round2(sale - plannedCost),
    plannedMarginPct: pct(sale - plannedCost, sale),
    committed,
    actualCost,
    actualMargin: round2(sale - actualCost),
    actualMarginPct: pct(sale - actualCost, sale),
    invoiced,
    toInvoice: round2(Math.max(0, sale - invoiced)),
    collected: num(f.collected_incl),
    outstanding: round2(Math.max(0, invoicedIncl - num(f.collected_incl))),
    overrunPct: plannedCost === 0 ? null : round2(((actualCost - plannedCost) / plannedCost) * 100),
  };
}

export type AlertKind = "budget_overrun" | "margin_low" | "overdue" | "invoiced_over_sale" | "supplier_over_committed";
export interface FinancialAlert {
  kind: AlertKind;
  severity: "warn" | "bad";
  value: number;
}
export const THRESHOLDS = { overrunPct: 5, marginPct: 12 };

/** Alertes de dépassement d'un chantier ou d'un lot (mêmes seuils que les règles remontées à Overlane). */
export function financialAlerts(f: Financials, th = THRESHOLDS): FinancialAlert[] {
  const m = margins(f);
  const out: FinancialAlert[] = [];
  if (m.overrunPct !== null && m.overrunPct > th.overrunPct) out.push({ kind: "budget_overrun", severity: m.overrunPct > th.overrunPct * 2 ? "bad" : "warn", value: m.overrunPct });
  if (m.sale > 0 && m.actualCost > 0 && m.actualMarginPct !== null && m.actualMarginPct < th.marginPct) out.push({ kind: "margin_low", severity: m.actualMarginPct < 0 ? "bad" : "warn", value: m.actualMarginPct });
  if (num(f.overdue_incl) > 0) out.push({ kind: "overdue", severity: "warn", value: num(f.overdue_incl) });
  if (m.invoiced > m.sale + 0.01) out.push({ kind: "invoiced_over_sale", severity: "bad", value: round2(m.invoiced - m.sale) });
  if (num(f.supplier_invoiced) > m.committed + 0.01 && m.committed > 0) out.push({ kind: "supplier_over_committed", severity: "warn", value: round2(num(f.supplier_invoiced) - m.committed) });
  return out;
}

// ----- Trésorerie prévisionnelle à 90 jours -----
export interface CashEntry {
  due_date: string | null;
  amount: number | string;
}
export interface CashBucket {
  from: number;
  to: number;
  inflow: number;
  outflow: number;
  net: number;
  cumulative: number;
}
const dayDiff = (a: string, b: string) => Math.round((Date.parse(a.slice(0, 10) + "T00:00:00Z") - Date.parse(b.slice(0, 10) + "T00:00:00Z")) / 86400000);

/**
 * Encaissements attendus moins décaissements attendus, par tranche de 30 jours.
 * Une échéance dépassée ou absente compte dans la première tranche ; au-delà de 90 jours, elle ne compte pas.
 */
export function cashForecast(receivables: CashEntry[], payables: CashEntry[], today: string): { buckets: CashBucket[]; inflow: number; outflow: number; net: number } {
  const buckets: CashBucket[] = [0, 1, 2].map((i) => ({ from: i * 30 + (i ? 1 : 0), to: (i + 1) * 30, inflow: 0, outflow: 0, net: 0, cumulative: 0 }));
  const slot = (d: string | null) => {
    const n = d ? Math.max(0, dayDiff(d, today)) : 0;
    return n > 90 ? -1 : Math.min(2, Math.floor(Math.max(0, n - 1) / 30));
  };
  for (const r of receivables) {
    const s = slot(r.due_date);
    if (s >= 0) buckets[s].inflow = round2(buckets[s].inflow + num(r.amount));
  }
  for (const p of payables) {
    const s = slot(p.due_date);
    if (s >= 0) buckets[s].outflow = round2(buckets[s].outflow + num(p.amount));
  }
  let cum = 0;
  for (const b of buckets) {
    b.net = round2(b.inflow - b.outflow);
    cum = round2(cum + b.net);
    b.cumulative = cum;
  }
  const inflow = round2(buckets.reduce((s, b) => s + b.inflow, 0));
  const outflow = round2(buckets.reduce((s, b) => s + b.outflow, 0));
  return { buckets, inflow, outflow, net: round2(inflow - outflow) };
}

/** Jours de retard d'une échéance (0 si elle n'est pas dépassée). */
export const daysLate = (dueDate: string | null, today: string) => (dueDate ? Math.max(0, dayDiff(today, dueDate)) : 0);

// ----- Export comptable -----
export type Cell = string | number | null | undefined;
/** CSV lisible par un tableur belge : point-virgule, virgule décimale, guillemets doublés, marque d'ordre des octets. */
export function toCsv(rows: Cell[][]): string {
  const cell = (c: Cell) => {
    if (c === null || c === undefined) return "";
    const s = typeof c === "number" ? c.toFixed(2).replace(".", ",") : String(c);
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
}

// ----- UBL (Peppol BIS Billing 3.0) -----
export interface Party {
  name: string;
  vat: string;
  address: string;
  postal_code: string;
  city: string;
  country: string;
  email?: string;
  iban?: string;
  bic?: string;
  peppol_id?: string | null;
}
export interface UblLine {
  label: string;
  unit: string;
  quantity: number | string;
  unit_price: number | string;
  vat_rate: number | string;
}
export interface UblInvoice {
  number: string;
  kind: string;
  issue_date: string;
  due_date: string | null;
  reverse_charge: boolean;
  structured_communication: string | null;
  legal_mentions: string;
  project_ref: string;
  credited_number?: string | null;
}
const x = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const digits = (s: string) => s.replace(/\D/g, "");
const amt = (n: number) => n.toFixed(2);
/** Numéro de TVA au format attendu (BE0123456789). */
const vatId = (vat: string, country: string) => {
  const v = vat.replace(/[\s.]/g, "").toUpperCase();
  return /^[A-Z]{2}/.test(v) ? v : `${country.toUpperCase()}${v}`;
};

function ublParty(tag: string, p: Party, scheme: string): string {
  const id = p.peppol_id ? p.peppol_id.replace(/^\d{4}:/, "") : digits(p.vat);
  const sch = p.peppol_id && /^\d{4}:/.test(p.peppol_id) ? p.peppol_id.slice(0, 4) : scheme;
  return [
    `<cac:${tag}><cac:Party>`,
    id ? `<cbc:EndpointID schemeID="${x(sch)}">${x(id)}</cbc:EndpointID>` : "",
    `<cac:PartyName><cbc:Name>${x(p.name)}</cbc:Name></cac:PartyName>`,
    `<cac:PostalAddress><cbc:StreetName>${x(p.address)}</cbc:StreetName><cbc:CityName>${x(p.city)}</cbc:CityName><cbc:PostalZone>${x(p.postal_code)}</cbc:PostalZone><cac:Country><cbc:IdentificationCode>${x(p.country || "BE")}</cbc:IdentificationCode></cac:Country></cac:PostalAddress>`,
    p.vat ? `<cac:PartyTaxScheme><cbc:CompanyID>${x(vatId(p.vat, p.country || "BE"))}</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>` : "",
    `<cac:PartyLegalEntity><cbc:RegistrationName>${x(p.name)}</cbc:RegistrationName>${p.vat ? `<cbc:CompanyID>${x(digits(p.vat))}</cbc:CompanyID>` : ""}</cac:PartyLegalEntity>`,
    p.email ? `<cac:Contact><cbc:ElectronicMail>${x(p.email)}</cbc:ElectronicMail></cac:Contact>` : "",
    `</cac:Party></cac:${tag}>`,
  ].join("");
}

/** Facture ou note de crédit au format UBL 2.1 (Peppol BIS Billing 3.0). Le fichier se télécharge : rien n'est transmis. */
export function invoiceUbl(inv: UblInvoice, lines: UblLine[], seller: Party, buyer: Party, scheme = "0208"): string {
  const credit = inv.kind === "credit_note";
  const sign = credit ? -1 : 1;
  const root = credit ? "CreditNote" : "Invoice";
  const tot = invoiceTotals(lines, inv.reverse_charge);
  const cat = (rate: number) => (inv.reverse_charge ? "AE" : rate === 0 ? "Z" : "S");
  const taxCat = (rate: number) =>
    `<cbc:ID>${cat(rate)}</cbc:ID><cbc:Percent>${inv.reverse_charge ? "0" : rate}</cbc:Percent>${inv.reverse_charge ? `<cbc:TaxExemptionReasonCode>VATEX-EU-AE</cbc:TaxExemptionReasonCode><cbc:TaxExemptionReason>${x(inv.legal_mentions || "Reverse charge")}</cbc:TaxExemptionReason>` : ""}<cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>`;
  const head = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<${root} xmlns="urn:oasis:names:specification:ubl:schema:xsd:${root}-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">`,
    `<cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0</cbc:CustomizationID>`,
    `<cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>`,
    `<cbc:ID>${x(inv.number)}</cbc:ID>`,
    `<cbc:IssueDate>${x(inv.issue_date)}</cbc:IssueDate>`,
    !credit && inv.due_date ? `<cbc:DueDate>${x(inv.due_date)}</cbc:DueDate>` : "",
    credit ? `<cbc:CreditNoteTypeCode>381</cbc:CreditNoteTypeCode>` : `<cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>`,
    inv.legal_mentions ? `<cbc:Note>${x(inv.legal_mentions)}</cbc:Note>` : "",
    `<cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>`,
    `<cbc:BuyerReference>${x(inv.project_ref || inv.number)}</cbc:BuyerReference>`,
    credit && inv.credited_number ? `<cac:BillingReference><cac:InvoiceDocumentReference><cbc:ID>${x(inv.credited_number)}</cbc:ID></cac:InvoiceDocumentReference></cac:BillingReference>` : "",
    ublParty("AccountingSupplierParty", seller, scheme),
    ublParty("AccountingCustomerParty", buyer, scheme),
    seller.iban
      ? `<cac:PaymentMeans><cbc:PaymentMeansCode>30</cbc:PaymentMeansCode>${inv.structured_communication ? `<cbc:PaymentID>${x(inv.structured_communication)}</cbc:PaymentID>` : ""}<cac:PayeeFinancialAccount><cbc:ID>${x(seller.iban.replace(/\s/g, ""))}</cbc:ID>${seller.bic ? `<cac:FinancialInstitutionBranch><cbc:ID>${x(seller.bic)}</cbc:ID></cac:FinancialInstitutionBranch>` : ""}</cac:PayeeFinancialAccount></cac:PaymentMeans>`
      : "",
    `<cac:TaxTotal><cbc:TaxAmount currencyID="EUR">${amt(sign * tot.vat)}</cbc:TaxAmount>`,
    ...tot.groups.map((g) => `<cac:TaxSubtotal><cbc:TaxableAmount currencyID="EUR">${amt(sign * g.base)}</cbc:TaxableAmount><cbc:TaxAmount currencyID="EUR">${amt(sign * g.vat)}</cbc:TaxAmount><cac:TaxCategory>${taxCat(g.rate)}</cac:TaxCategory></cac:TaxSubtotal>`),
    `</cac:TaxTotal>`,
    `<cac:LegalMonetaryTotal><cbc:LineExtensionAmount currencyID="EUR">${amt(sign * tot.excl)}</cbc:LineExtensionAmount><cbc:TaxExclusiveAmount currencyID="EUR">${amt(sign * tot.excl)}</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount currencyID="EUR">${amt(sign * tot.incl)}</cbc:TaxInclusiveAmount><cbc:PayableAmount currencyID="EUR">${amt(sign * tot.incl)}</cbc:PayableAmount></cac:LegalMonetaryTotal>`,
  ];
  const body = lines.map((l, i) => {
    const q = sign * num(l.quantity);
    return `<cac:${root}Line><cbc:ID>${i + 1}</cbc:ID><cbc:${credit ? "Credited" : "Invoiced"}Quantity unitCode="C62">${q}</cbc:${credit ? "Credited" : "Invoiced"}Quantity><cbc:LineExtensionAmount currencyID="EUR">${amt(sign * lineAmount(l))}</cbc:LineExtensionAmount><cac:Item><cbc:Name>${x(l.label)}</cbc:Name><cac:ClassifiedTaxCategory><cbc:ID>${cat(num(l.vat_rate))}</cbc:ID><cbc:Percent>${inv.reverse_charge ? "0" : num(l.vat_rate)}</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:ClassifiedTaxCategory></cac:Item><cac:Price><cbc:PriceAmount currencyID="EUR">${num(l.unit_price)}</cbc:PriceAmount></cac:Price></cac:${root}Line>`;
  });
  return [...head, ...body, `</${root}>`].filter(Boolean).join("\n");
}

// ----- Document imprimable (PDF par l'impression du navigateur) -----
export interface PrintLabels {
  title: string;
  number: string;
  date: string;
  due: string;
  project: string;
  client: string;
  vatNumber: string;
  description: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  vatRate: string;
  amount: string;
  totalExcl: string;
  vat: string;
  totalIncl: string;
  payment: string;
  communication: string;
  iban: string;
  draft: string;
  reverseCharge: string;
}
export interface PrintData {
  number: string;
  issue_date: string;
  due_date: string;
  reverse_charge: boolean;
  structured_communication: string;
  legal_mentions: string;
  project: string;
  draft: boolean;
}
const h = x;
const eur = (n: number) => `${n.toLocaleString("fr-BE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

/** Page HTML autonome d'une facture, prête à imprimer en PDF (gabarit repris de BuildFlow v1). */
export function invoiceHtml(d: PrintData, lines: UblLine[], seller: Party, buyer: Party, L: PrintLabels): string {
  const tot = invoiceTotals(lines, d.reverse_charge);
  const rows = lines
    .map((l) => `<tr><td>${h(l.label)}</td><td class="r">${num(l.quantity).toLocaleString("fr-BE", { maximumFractionDigits: 3 })}</td><td>${h(l.unit)}</td><td class="r">${eur(num(l.unit_price))}</td><td class="r">${d.reverse_charge ? "—" : `${num(l.vat_rate)} %`}</td><td class="r">${eur(lineAmount(l))}</td></tr>`)
    .join("");
  const vatRows = d.reverse_charge
    ? `<tr><td>${h(L.vat)}</td><td class="r">${h(L.reverseCharge)}</td></tr>`
    : tot.groups.map((g) => `<tr><td>${h(L.vat)} ${g.rate} % (${eur(g.base)})</td><td class="r">${eur(g.vat)}</td></tr>`).join("");
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${h(L.title)} ${h(d.number)}</title><style>
*{box-sizing:border-box}body{font:13px/1.5 -apple-system,"Segoe UI",Helvetica,Arial,sans-serif;color:#1c1917;margin:0;padding:32px;max-width:860px;margin:auto}
h1{font-size:22px;margin:0 0 4px}.muted{color:#78716c}.top{display:flex;justify-content:space-between;gap:24px;flex-wrap:wrap;margin-bottom:28px}
.box{border:1px solid #e7e5e4;border-radius:8px;padding:12px 14px;min-width:240px}table{width:100%;border-collapse:collapse;margin-top:16px}
th{font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:#78716c;text-align:left;border-bottom:2px solid #1c1917;padding:6px 8px}
td{padding:7px 8px;border-bottom:1px solid #e7e5e4;vertical-align:top}.r{text-align:right;white-space:nowrap}
.tot{margin-left:auto;width:min(100%,340px)}.tot td{border:0;padding:4px 8px}.tot .g td{font-weight:700;font-size:15px;border-top:2px solid #1c1917}
.pay{margin-top:24px;border:1px solid #e7e5e4;border-radius:8px;padding:12px 14px}.legal{margin-top:16px;font-size:11.5px;color:#57534e;white-space:pre-line}
.draft{position:fixed;top:38%;left:0;right:0;text-align:center;font-size:90px;font-weight:800;color:rgba(0,0,0,.06);transform:rotate(-20deg);pointer-events:none}
@media print{body{padding:0}.noprint{display:none}}
</style></head><body>${d.draft ? `<div class="draft">${h(L.draft)}</div>` : ""}
<div class="top"><div><h1>${h(seller.name)}</h1><div class="muted">${h(seller.address)}<br>${h(seller.postal_code)} ${h(seller.city)}<br>${h(L.vatNumber)} ${h(seller.vat)}${seller.email ? `<br>${h(seller.email)}` : ""}</div></div>
<div class="box"><strong>${h(L.title)} ${h(d.number)}</strong><br>${h(L.date)} : ${h(d.issue_date)}<br>${h(L.due)} : ${h(d.due_date)}<br>${h(L.project)} : ${h(d.project)}</div></div>
<div class="box" style="max-width:360px"><span class="muted">${h(L.client)}</span><br><strong>${h(buyer.name)}</strong><br>${h(buyer.address)}<br>${h(buyer.postal_code)} ${h(buyer.city)}${buyer.vat ? `<br>${h(L.vatNumber)} ${h(buyer.vat)}` : ""}</div>
<table><thead><tr><th>${h(L.description)}</th><th class="r">${h(L.quantity)}</th><th>${h(L.unit)}</th><th class="r">${h(L.unitPrice)}</th><th class="r">${h(L.vatRate)}</th><th class="r">${h(L.amount)}</th></tr></thead><tbody>${rows}</tbody></table>
<table class="tot"><tr><td>${h(L.totalExcl)}</td><td class="r">${eur(tot.excl)}</td></tr>${vatRows}<tr class="g"><td>${h(L.totalIncl)}</td><td class="r">${eur(tot.incl)}</td></tr></table>
<div class="pay"><strong>${h(L.payment)}</strong><br>${h(L.iban)} : ${h(seller.iban ?? "")}${seller.bic ? ` (${h(seller.bic)})` : ""}<br>${h(L.communication)} : <strong>${h(d.structured_communication)}</strong></div>
${d.legal_mentions ? `<div class="legal">${h(d.legal_mentions)}</div>` : ""}
</body></html>`;
}
