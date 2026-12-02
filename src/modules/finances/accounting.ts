/**
 * Export comptable : des factures émises et reçues d'une période vers des écritures équilibrées, puis vers
 * les fichiers remis au comptable. Fonctions pures, essayées par compta.test.mjs (node --test).
 *
 * Ce qui est certain : les écritures (débit = crédit, au centime) et leur fichier lisible par un tableur.
 * Ce qui suit une structure publiée mais n'a pas été essayé dans le logiciel : les fichiers ACT et CSF de WinBooks.
 * Journaux, comptes et codes TVA viennent des réglages de l'entreprise : rien n'est figé ici, sauf les valeurs proposées.
 */
import { lineAmount, num, round2, toCsv, type Cell } from "./calc.ts";
import { belgianEnterpriseNumber } from "./ubl.ts";

// ----- Réglages -----
export type VatKey = "r21" | "r12" | "r6" | "r0" | "rc";
export type VatCodes = Record<VatKey, string>;
export interface AccountingSettings {
  sales_journal: string;
  sales_credit_journal: string;
  purchase_journal: string;
  purchase_credit_journal: string;
  customers_account: string;
  suppliers_account: string;
  sales_account: string;
  deposits_account: string;
  purchases_subcontractor: string;
  purchases_materials: string;
  purchases_other: string;
  vat_due_account: string;
  vat_deductible_account: string;
  sales_vat: VatCodes;
  purchases_vat: VatCodes;
  /** Premier mois de l'exercice (1 = janvier) : sert à numéroter les périodes. */
  fiscal_year_start: number;
  /** Adresses d'import du dossier WinAuditor (une par journal), affichées avec le dossier à remettre. */
  winauditor_sales_email: string;
  winauditor_purchases_email: string;
}
/** Valeurs proposées : plan comptable minimum normalisé belge. Le code TVA « cocontractant » reste à fixer avec le comptable. */
export const DEFAULT_ACCOUNTING: AccountingSettings = {
  sales_journal: "VEN",
  sales_credit_journal: "NCV",
  purchase_journal: "ACH",
  purchase_credit_journal: "NCA",
  customers_account: "400000",
  suppliers_account: "440000",
  sales_account: "700000",
  deposits_account: "460000",
  purchases_subcontractor: "603000",
  purchases_materials: "600000",
  purchases_other: "610000",
  vat_due_account: "451000",
  vat_deductible_account: "411000",
  sales_vat: { r21: "21", r12: "12", r6: "6", r0: "0", rc: "" },
  purchases_vat: { r21: "21", r12: "12", r6: "6", r0: "0", rc: "" },
  fiscal_year_start: 1,
  winauditor_sales_email: "",
  winauditor_purchases_email: "",
};
export const VAT_KEYS: VatKey[] = ["r21", "r12", "r6", "r0", "rc"];
const str = (v: unknown, d: string) => (typeof v === "string" ? v.trim() : d);
/** Réglages enregistrés complétés par les valeurs proposées (une clé inconnue ou mal typée est ignorée). */
export function accountingSettings(raw: unknown): AccountingSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_ACCOUNTING;
  const codes = (v: unknown, def: VatCodes): VatCodes => {
    const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    return Object.fromEntries(VAT_KEYS.map((k) => [k, str(o[k], def[k])])) as VatCodes;
  };
  const out = { ...d } as unknown as Record<string, unknown>;
  for (const k of Object.keys(d)) if (typeof (d as unknown as Record<string, unknown>)[k] === "string") out[k] = str(r[k], (d as unknown as Record<string, string>)[k]);
  const month = Number(r.fiscal_year_start);
  return { ...(out as unknown as AccountingSettings), sales_vat: codes(r.sales_vat, d.sales_vat), purchases_vat: codes(r.purchases_vat, d.purchases_vat), fiscal_year_start: Number.isInteger(month) && month >= 1 && month <= 12 ? month : 1 };
}

// ----- Pièces à exporter -----
export interface ThirdParty {
  id: string;
  name: string;
  vat: string;
  address: string;
  postal_code: string;
  city: string;
  country: string;
  is_company: boolean;
  iban?: string;
  phone?: string;
}
export interface SaleDoc {
  id: string;
  number: string;
  kind: string;
  issue_date: string | null;
  due_date: string | null;
  total_excl: number | string;
  total_vat: number | string;
  total_incl: number | string;
  reverse_charge: boolean;
  structured_communication: string | null;
  partner: ThirdParty | null;
  project: string;
  /** Lignes de la facture ; une ligne d'une facture d'acompte ou qui déduit un acompte va au compte des acomptes. */
  lines: { quantity: number | string; unit_price: number | string; vat_rate: number | string; deducts_invoice_id?: string | null; deposit?: boolean }[];
}
export interface PurchaseDoc {
  id: string;
  number: string;
  kind: string;
  invoice_date: string | null;
  due_date: string | null;
  total_excl: number | string;
  total_vat: number | string;
  total_incl: number | string;
  reverse_charge: boolean;
  partner: ThirdParty | null;
  project: string;
}

export const inPeriod = (date: string | null, from: string, to: string) => !!date && date.slice(0, 10) >= from && date.slice(0, 10) <= to;
const ISSUED = ["sent", "partially_paid", "paid", "cancelled"];
const BOOKABLE = ["approved", "paid"];
/**
 * Pièces d'une période. Ventes : toute facture ou note de crédit numérotée (une facture annulée reste dans les
 * livres, avec sa note de crédit). Achats : factures validées pour paiement ou payées (§ 8.5) ; les autres attendent.
 */
export function selectPeriod<I extends { number: string; status: string; issue_date: string | null }, S extends { status: string; invoice_date: string | null }>(invoices: I[], supplierInvoices: S[], from: string, to: string) {
  const sales = invoices.filter((i) => i.number && ISSUED.includes(i.status) && inPeriod(i.issue_date, from, to)).sort((a, b) => a.number.localeCompare(b.number));
  const dated = supplierInvoices.filter((s) => s.status !== "cancelled" && inPeriod(s.invoice_date, from, to));
  const purchases = dated.filter((s) => BOOKABLE.includes(s.status)).sort((a, b) => (a.invoice_date ?? "").localeCompare(b.invoice_date ?? ""));
  return { sales, purchases, pendingPurchases: dated.length - purchases.length, undatedPurchases: supplierInvoices.filter((s) => BOOKABLE.includes(s.status) && !s.invoice_date).length };
}

// ----- Écritures -----
export type PostingType = "third" | "general" | "vat" | "vat0";
export interface Posting {
  type: PostingType;
  account: string;
  /** Débit positif, crédit négatif. */
  amount: number;
  vat_code: string;
  vat_base: number;
}
export type EntryIssue = "third_missing" | "totals" | "unbalanced" | "vat_rate_unknown" | "vat_code_missing" | "account_missing";
export interface Entry {
  source: "sale" | "purchase";
  id: string;
  journal: string;
  /** Type de journal au sens de WinBooks : 0 achat, 1 note de crédit sur achat, 2 vente, 3 note de crédit sur vente. */
  dbktype: 0 | 1 | 2 | 3;
  number: string;
  date: string;
  due_date: string | null;
  third: ThirdParty | null;
  third_ref: string;
  comment: string;
  communication: string;
  excl: number;
  vat: number;
  incl: number;
  postings: Posting[];
  issues: EntryIssue[];
}

/** Référence comptable d'un tiers (10 caractères) : son numéro d'entreprise, sinon son numéro de TVA, sinon un code tiré de sa fiche. */
export function thirdRef(p: ThirdParty | null): string {
  if (!p) return "";
  const bce = belgianEnterpriseNumber(p.vat);
  if (bce) return bce;
  const vat = p.vat.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  if (vat) return vat.slice(-10);
  return `T${p.id.replace(/[^A-Za-z0-9]/g, "").slice(0, 9).toUpperCase()}`;
}
const rateKey = (rate: number): VatKey | null => (rate === 21 ? "r21" : rate === 12 ? "r12" : rate === 6 ? "r6" : rate === 0 ? "r0" : null);
/** Taux d'une facture reçue dont on ne connaît que les totaux : 21, 12 ou 6 % si la TVA correspond à deux centimes près. */
export function detectRate(excl: number, vat: number): number | null {
  if (vat === 0) return 0;
  for (const r of [21, 12, 6]) if (Math.abs(round2((excl * r) / 100) - vat) <= 0.02) return r;
  return null;
}
const finish = (e: Entry): Entry => {
  if (!e.third) e.issues.push("third_missing");
  if (round2(e.postings.reduce((s, p) => s + p.amount, 0)) !== 0) e.issues.push("unbalanced");
  if (e.postings.some((p) => !p.account && p.type !== "vat0")) e.issues.push("account_missing");
  if (e.postings.some((p) => (p.type === "vat" || p.type === "vat0") && !p.vat_code)) e.issues.push("vat_code_missing");
  e.issues = [...new Set(e.issues)];
  return e;
};

/** Facture ou note de crédit client : le client au débit, les ventes et la TVA due au crédit (signes inversés pour une note de crédit). */
export function saleEntry(d: SaleDoc, s: AccountingSettings): Entry {
  const credit = d.kind === "credit_note";
  const bases = new Map<string, { account: string; rate: number; base: number }>();
  const byRate = new Map<number, number>();
  for (const l of d.lines) {
    const rate = num(l.vat_rate);
    const account = l.deposit || l.deducts_invoice_id ? s.deposits_account : s.sales_account;
    const key = `${account}|${rate}`;
    const b = bases.get(key) ?? { account, rate, base: 0 };
    b.base = round2(b.base + lineAmount(l));
    bases.set(key, b);
    byRate.set(rate, round2((byRate.get(rate) ?? 0) + lineAmount(l)));
  }
  const excl = round2([...byRate.values()].reduce((a, b) => a + b, 0));
  const postings: Posting[] = [];
  const issues: EntryIssue[] = [];
  let vat = 0;
  const code = (rate: number) => {
    const k = d.reverse_charge ? "rc" : rateKey(rate);
    if (!k) issues.push("vat_rate_unknown");
    return k ? s.sales_vat[k] : "";
  };
  for (const b of bases.values()) if (b.base !== 0) postings.push({ type: "general", account: b.account, amount: -b.base, vat_code: code(b.rate), vat_base: 0 });
  if (d.reverse_charge) {
    postings.push({ type: "vat0", account: "", amount: 0, vat_code: s.sales_vat.rc, vat_base: excl });
  } else {
    for (const [rate, base] of [...byRate.entries()].sort((a, b) => b[0] - a[0])) {
      if (base === 0) continue;
      const tax = round2((base * rate) / 100);
      vat = round2(vat + tax);
      if (rate === 0 || tax === 0) postings.push({ type: "vat0", account: "", amount: 0, vat_code: code(rate), vat_base: base });
      else postings.push({ type: "vat", account: s.vat_due_account, amount: -tax, vat_code: code(rate), vat_base: base });
    }
  }
  const incl = round2(excl + vat);
  postings.unshift({ type: "third", account: s.customers_account, amount: incl, vat_code: "", vat_base: excl });
  if (excl !== round2(num(d.total_excl)) || vat !== round2(num(d.total_vat)) || incl !== round2(num(d.total_incl))) issues.push("totals");
  return finish({
    source: "sale", id: d.id, journal: credit ? s.sales_credit_journal : s.sales_journal, dbktype: credit ? 3 : 2, number: d.number, date: d.issue_date ?? "", due_date: d.due_date,
    third: d.partner, third_ref: thirdRef(d.partner), comment: [d.partner?.name, d.project].filter(Boolean).join(" - "), communication: d.structured_communication ?? "", excl, vat, incl, postings, issues,
  });
}

/** Facture reçue : la charge et la TVA déductible au débit, le fournisseur au crédit. Seuls les totaux sont connus. */
export function purchaseEntry(d: PurchaseDoc, s: AccountingSettings): Entry {
  const excl = round2(num(d.total_excl));
  const vat = d.reverse_charge ? 0 : round2(num(d.total_vat));
  const incl = round2(excl + vat);
  const credit = incl < 0;
  const issues: EntryIssue[] = [];
  const account = d.kind === "subcontractor" ? s.purchases_subcontractor : d.kind === "materials" ? s.purchases_materials : s.purchases_other;
  const rate = d.reverse_charge ? 0 : detectRate(excl, vat);
  const key = d.reverse_charge ? "rc" : rate === null ? null : rateKey(rate);
  if (!key) issues.push("vat_rate_unknown");
  const code = key ? s.purchases_vat[key] : "";
  const postings: Posting[] = [
    { type: "third", account: s.suppliers_account, amount: -incl, vat_code: "", vat_base: excl },
    { type: "general", account, amount: excl, vat_code: code, vat_base: 0 },
  ];
  if (vat !== 0) postings.push({ type: "vat", account: s.vat_deductible_account, amount: vat, vat_code: code, vat_base: excl });
  else postings.push({ type: "vat0", account: "", amount: 0, vat_code: code, vat_base: excl });
  if (!d.reverse_charge && incl !== round2(num(d.total_incl))) issues.push("totals");
  if (d.reverse_charge && round2(num(d.total_vat)) !== 0) issues.push("totals");
  return finish({
    source: "purchase", id: d.id, journal: credit ? s.purchase_credit_journal : s.purchase_journal, dbktype: credit ? 1 : 0, number: d.number, date: d.invoice_date ?? "", due_date: d.due_date,
    third: d.partner, third_ref: thirdRef(d.partner), comment: [d.number, d.partner?.name].filter(Boolean).join(" - "), communication: "", excl, vat, incl, postings, issues,
  });
}

export interface ExportSummary {
  sales: number;
  purchases: number;
  salesExcl: number;
  purchasesExcl: number;
  issues: { entry: Entry; code: EntryIssue }[];
  /** Réglages manquants qui empêchent tout export d'écritures. */
  missing: (keyof AccountingSettings)[];
}
export function exportSummary(entries: Entry[], s: AccountingSettings): ExportSummary {
  const sales = entries.filter((e) => e.source === "sale");
  const purchases = entries.filter((e) => e.source === "purchase");
  const need: (keyof AccountingSettings)[] = ["sales_journal", "sales_credit_journal", "purchase_journal", "purchase_credit_journal", "customers_account", "suppliers_account", "sales_account", "deposits_account", "purchases_subcontractor", "purchases_materials", "purchases_other", "vat_due_account", "vat_deductible_account"];
  return {
    sales: sales.length,
    purchases: purchases.length,
    salesExcl: round2(sales.reduce((a, e) => a + e.excl, 0)),
    purchasesExcl: round2(purchases.reduce((a, e) => a + e.excl, 0)),
    issues: entries.flatMap((entry) => entry.issues.map((code) => ({ entry, code }))),
    missing: need.filter((k) => !String(s[k] ?? "").trim()),
  };
}

// ----- Fichier des écritures, lisible par un tableur -----
export interface EntryLabels {
  head: string[];
  third: string;
  vat: string;
  vatBase: string;
}
/** Une ligne par mouvement : journal, pièce, date, échéance, compte, tiers, libellé, débit, crédit, code TVA, base TVA. */
export function entriesCsv(entries: Entry[], L: EntryLabels): string {
  const rows: Cell[][] = [L.head];
  for (const e of entries) {
    for (const p of e.postings) {
      const label = p.type === "vat" ? `${L.vat} ${e.comment}` : p.type === "vat0" ? `${L.vatBase} ${e.comment}` : e.comment;
      rows.push([e.journal, e.number, e.date, e.due_date, p.account, p.type === "third" ? e.third_ref : "", p.type === "third" ? (e.third?.name ?? "") : "", label.trim(), p.amount > 0 ? p.amount : p.amount === 0 ? 0 : null, p.amount < 0 ? -p.amount : null, p.vat_code, p.type === "third" ? null : p.type === "general" ? null : p.vat_base]);
    }
  }
  return toCsv(rows);
}

// ----- WinBooks : fichiers ACT (écritures) et CSF (tiers), texte délimité -----
const q = (s: unknown, max: number) => `"${String(s ?? "").replace(/["\r\n]/g, " ").replace(/\s+/g, " ").trim().slice(0, max)}"`;
const n3 = (n: number) => (Object.is(n, -0) ? 0 : n).toFixed(2);
const ymd = (d: string | null) => (d ? d.slice(0, 10).replace(/-/g, "") : "");
/** Période WinBooks (01 à 12) d'une date, selon le premier mois de l'exercice. */
export function winbooksPeriod(date: string, fiscalStart: number): string {
  const month = Number(date.slice(5, 7));
  return String(((month - fiscalStart + 12) % 12) + 1).padStart(2, "0");
}
/**
 * Numéro de pièce WinBooks : des chiffres seulement, huit au plus. Vente : les chiffres du numéro de facture
 * (F-2026-0012 → 20260012). Achat : année, mois et rang dans la période, le numéro du fournisseur allant au libellé.
 */
export function winbooksDocNumbers(entries: Entry[]): Map<string, string> {
  const out = new Map<string, string>();
  const rank = new Map<string, number>();
  for (const e of entries) {
    if (e.source === "sale") out.set(e.id, e.number.replace(/\D/g, "").slice(-8));
    else {
      const key = `${e.journal}|${e.date.slice(0, 7)}`;
      const r = (rank.get(key) ?? 0) + 1;
      rank.set(key, r);
      out.set(e.id, `${e.date.slice(2, 4)}${e.date.slice(5, 7)}${String(r).padStart(4, "0")}`);
    }
  }
  return out;
}

/**
 * Fichier ACT : structure publiée par WinBooks (import de données externes, annexe 2), champs dans l'ordre du fichier,
 * de DOCTYPE à DOCSTATUS. Montants en euros, débit positif et crédit négatif ; BOOKYEAR vide (exercice ouvert).
 */
export function winbooksAct(entries: Entry[], s: AccountingSettings): string {
  const docs = winbooksDocNumbers(entries);
  const lines: string[] = [];
  for (const e of entries) {
    const sign = e.source === "sale" ? 1 : -1;
    for (const p of e.postings) {
      const doctype = p.type === "third" ? (e.source === "sale" ? "1" : "2") : p.type === "vat0" ? "4" : "3";
      const isVat = p.type === "vat" || p.type === "vat0";
      lines.push(
        [
          q(doctype, 1), q(e.journal, 6), q(e.dbktype, 1), q(docs.get(e.id), 8), q(isVat ? "VAT" : "", 3), q("", 5),
          q(p.account, 8), q(e.third_ref, 10), q("", 1), q(winbooksPeriod(e.date, s.fiscal_year_start), 2),
          ymd(e.date), ymd(e.date), ymd(e.due_date ?? e.date), q(e.comment, 40), q(e.communication, 35),
          n3(0), n3(p.amount), n3(p.type === "third" ? sign * p.vat_base : isVat ? sign * p.vat_base : 0), q(isVat ? p.vat_code : "", 6),
          n3(0), q("", 3), n3(0), n3(p.type === "third" ? sign * e.vat : 0), q(p.type === "general" && /^\d{6}$/.test(p.vat_code) ? p.vat_code : "", 6),
          "0", "0", q("", 8), "", "F", "F", "F", "F", "F", q("", 1), "F", q("", 1),
        ].join(","),
      );
    }
  }
  return lines.join("\r\n") + (lines.length ? "\r\n" : "");
}

/** Fichier CSF : une fiche par tiers cité dans les écritures, de NUMBER à CURRENCY (TYPE 1 client, 2 fournisseur). */
export function winbooksCsf(entries: Entry[], s: AccountingSettings): string {
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const e of entries) {
    const t = e.third;
    const type = e.source === "sale" ? "1" : "2";
    if (!t || seen.has(`${type}|${e.third_ref}`)) continue;
    seen.add(`${type}|${e.third_ref}`);
    const code = e.postings.find((p) => p.type === "general")?.vat_code ?? "";
    lines.push(
      [
        q(e.third_ref, 10), q(type, 1), q(t.name, 40), q("", 40), q("", 6), q("", 6), q(t.address, 40), q("", 40), q(t.vat.trim() ? "1" : "3", 1), q((t.country || "BE").toUpperCase(), 2),
        q(t.vat, 17), q("", 4), q(t.phone, 20), q("", 20), q("", 14), q(t.postal_code, 10), q(t.city, 30), q("", 10), q("F", 1), q("", 5),
        q(type === "1" ? s.customers_account : s.suppliers_account, 8), q(/^\d{6}$/.test(code) ? code : "", 10), q("", 3),
      ].join(","),
    );
  }
  return lines.join("\r\n") + (lines.length ? "\r\n" : "");
}
