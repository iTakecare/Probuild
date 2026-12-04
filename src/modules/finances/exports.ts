/** Documents sortants : facture imprimable, fichier UBL (Peppol), exports comptables, texte de relance. */
import type { Organization, Partner, Project } from "@/domain/types";
import { fmtDate, fmtEur, todayIso } from "@/lib/format";
import { t } from "@/i18n";
import { daysLate, invoiceHtml, num, toCsv, type Cell, type Party, type PrintLabels } from "./calc";
import { entriesCsv, purchaseEntry, saleEntry, selectPeriod, winbooksAct, winbooksCsf, type AccountingSettings, type Entry, type ThirdParty } from "./accounting";
import { checkUbl, invoiceUbl, ublFileName, type UblDocument, type UblIssue, type UblParty } from "./ubl";
import type { Invoice, InvoiceLine, SupplierInvoice } from "./types";
import { formatIban } from "@/lib/contactFormat";
import type { ZipEntry } from "./zip";

const sellerOf = (org: Organization): Party => ({ name: org.name, vat: org.vat, address: org.address, postal_code: org.postal_code, city: org.city, country: org.country || "BE", email: org.email, iban: formatIban(org.iban), bic: org.bic });
const buyerOf = (p: Partner | undefined): Party => ({ name: p?.name ?? "", vat: p?.vat ?? "", address: p?.address ?? "", postal_code: p?.postal_code ?? "", city: p?.city ?? "", country: p?.country || "BE", email: p?.email, peppol_id: p?.peppol_id || null });

const printLabels = (inv: Invoice): PrintLabels => ({
  title: t(`finances.invKind.${inv.kind}`),
  number: t("finances.print.number"),
  date: t("finances.print.date"),
  due: t("finances.print.due"),
  project: t("finances.print.project"),
  client: t("finances.print.client"),
  vatNumber: t("finances.print.vatNumber"),
  description: t("finances.print.description"),
  quantity: t("finances.print.quantity"),
  unit: t("finances.print.unit"),
  unitPrice: t("finances.print.unitPrice"),
  vatRate: t("finances.col.vatRate"),
  amount: t("finances.print.amount"),
  totalExcl: t("finances.col.totalExcl"),
  vat: t("finances.col.vat"),
  totalIncl: t("finances.col.totalIncl"),
  payment: t("finances.print.payment"),
  communication: t("finances.print.communication"),
  iban: t("finances.print.iban"),
  draft: t("finances.print.draft"),
  reverseCharge: t("finances.print.reverseCharge"),
});

export function invoicePrintable(inv: Invoice, lines: InvoiceLine[], org: Organization, client: Partner | undefined, project: Project): string {
  const draft = inv.status === "draft" || inv.status === "controlled";
  return invoiceHtml(
    {
      number: inv.number || t("finances.print.noNumber"),
      issue_date: fmtDate(inv.issue_date ?? todayIso()),
      due_date: fmtDate(inv.due_date),
      reverse_charge: inv.reverse_charge,
      structured_communication: inv.structured_communication ?? "",
      legal_mentions: inv.legal_mentions,
      project: `${project.code} ${project.name}`.trim(),
      draft,
    },
    lines,
    sellerOf(org),
    buyerOf(client),
    printLabels(inv),
  );
}

// ----- Facture électronique (UBL, Peppol BIS Billing 3.0) -----
export interface UblParts {
  doc: UblDocument;
  lines: InvoiceLine[];
  seller: UblParty;
  buyer: UblParty;
}
/** Ce qu'il faut pour contrôler et fabriquer le fichier UBL d'une facture. `participant` : identifiant Peppol propre à l'entreprise, s'il est réglé. */
export function ublParts(inv: Invoice, lines: InvoiceLine[], org: Organization, client: Partner | undefined, project: Project, creditedNumber: string | null, participant = ""): UblParts {
  return {
    doc: {
      number: inv.number,
      kind: inv.kind,
      issue_date: inv.issue_date ?? todayIso(),
      due_date: inv.due_date,
      reverse_charge: inv.reverse_charge,
      structured_communication: inv.structured_communication,
      legal_mentions: inv.legal_mentions,
      project_ref: project.code || project.name,
      credited_number: creditedNumber,
      expected: { excl: num(inv.total_excl), vat: num(inv.total_vat), incl: num(inv.total_incl) },
    },
    lines,
    seller: { ...sellerOf(org), peppol_id: participant || null, phone: org.phone, is_company: true },
    buyer: { ...buyerOf(client), is_company: client?.is_company ?? true, phone: client?.phone },
  };
}
export const ublCheck = (p: UblParts): UblIssue[] => checkUbl(p.doc, p.lines, p.seller, p.buyer);
export const ublFile = (p: UblParts): string => invoiceUbl(p.doc, p.lines, p.seller, p.buyer);

// ----- Exports comptables d'une période -----
const thirdOf = (p: Partner | undefined): ThirdParty | null => (p ? { id: p.id, name: p.name, vat: p.vat, address: p.address, postal_code: p.postal_code, city: p.city, country: p.country || "BE", is_company: p.is_company, iban: p.iban, phone: p.phone } : null);
export interface PeriodData {
  from: string;
  to: string;
  sales: Invoice[];
  purchases: SupplierInvoice[];
  pendingPurchases: number;
  undatedPurchases: number;
  entries: Entry[];
}
/** Pièces de la période et leurs écritures, d'après les réglages comptables de l'entreprise. */
export function periodData(invoices: Invoice[], lines: InvoiceLine[], supplierInvoices: SupplierInvoice[], partners: Partner[], projects: Project[], settings: AccountingSettings, from: string, to: string): PeriodData {
  const sel = selectPeriod(invoices, supplierInvoices, from, to);
  const partner = (id: string | null) => thirdOf(partners.find((p) => p.id === id));
  const project = (id: string | null) => {
    const p = projects.find((x) => x.id === id);
    return p ? `${p.code} ${p.name}`.trim() : "";
  };
  const kindOf = new Map(invoices.map((i) => [i.id, i.kind]));
  const byInvoice = new Map<string, InvoiceLine[]>();
  for (const l of lines) byInvoice.set(l.invoice_id, [...(byInvoice.get(l.invoice_id) ?? []), l]);
  const entries = [
    ...sel.sales.map((i) => {
      // Une note de crédit suit la nature de la facture qu'elle annule : celle d'un acompte va au compte des acomptes.
      const deposit = (i.kind === "credit_note" ? kindOf.get(i.credits_invoice_id ?? "") : i.kind) === "deposit";
      const clientId = i.client_partner_id ?? projects.find((p) => p.id === i.project_id)?.client_partner_id ?? null;
      return saleEntry({ ...i, partner: partner(clientId), project: project(i.project_id), lines: (byInvoice.get(i.id) ?? []).map((l) => ({ quantity: l.quantity, unit_price: l.unit_price, vat_rate: l.vat_rate, deducts_invoice_id: l.deducts_invoice_id, deposit })) }, settings);
    }),
    ...sel.purchases.map((s) => purchaseEntry({ ...s, partner: partner(s.partner_id), project: project(s.project_id) }, settings)),
  ];
  return { from, to, ...sel, entries };
}

/** Fichier des écritures de la période, lisible par un tableur. */
export function periodEntriesCsv(d: PeriodData): string {
  return entriesCsv(d.entries, {
    head: ["journal", "number", "date", "due", "account", "thirdRef", "partner", "label", "debit", "credit", "vatCode", "vatBase"].map((k) => t(`finances.csv.${k}`)),
    third: "",
    vat: t("finances.csv.vat"),
    vatBase: t("finances.csv.vatBase"),
  });
}

/** Fichiers ACT et CSF de WinBooks (texte délimité), avec une notice : structure publiée, import à essayer par le comptable. */
export function winbooksFiles(d: PeriodData, settings: AccountingSettings): ZipEntry[] {
  return [
    { name: "ACT.txt", data: winbooksAct(d.entries, settings) },
    { name: "CSF.txt", data: winbooksCsf(d.entries, settings) },
    { name: "LISEZ-MOI.txt", data: t("finances.compta.winbooksReadme", { from: fmtDate(d.from), to: fmtDate(d.to), sales: d.sales.length, purchases: d.purchases.length }).replace(/\n/g, "\r\n") },
  ];
}

/**
 * Dossier à remettre à un logiciel comptable qui lit les factures UBL (WinAuditor) : une facture UBL par vente de la période.
 * Les factures reçues y sont jointes par l'écran (fichiers d'origine), qui complète aussi la notice.
 */
export function ublFolder(d: PeriodData, lines: InvoiceLine[], org: Organization, partners: Partner[], projects: Project[], invoices: Invoice[], participant: string): { files: ZipEntry[]; notCompliant: { number: string; issues: UblIssue[] }[] } {
  const files: ZipEntry[] = [];
  const notCompliant: { number: string; issues: UblIssue[] }[] = [];
  for (const inv of d.sales) {
    const project = projects.find((p) => p.id === inv.project_id);
    if (!project) continue;
    const client = partners.find((p) => p.id === (inv.client_partner_id ?? project.client_partner_id));
    const parts = ublParts(inv, lines.filter((l) => l.invoice_id === inv.id).sort((a, b) => a.position - b.position), org, client, project, invoices.find((i) => i.id === inv.credits_invoice_id)?.number ?? null, participant);
    const errors = ublCheck(parts).filter((i) => i.level === "error");
    if (errors.length) notCompliant.push({ number: inv.number, issues: errors });
    files.push({ name: `ventes/${ublFileName(inv.number)}`, data: ublFile(parts) });
  }
  return { files, notCompliant };
}

/** Récapitulatif de la période : une ligne par facture émise ou reçue, avec son journal. */
export function accountingCsv(d: PeriodData, partners: Partner[], projects: Project[]): string {
  const partner = (id: string | null) => partners.find((p) => p.id === id);
  const project = (id: string | null) => projects.find((p) => p.id === id);
  const journal = new Map(d.entries.map((e) => [e.id, e.journal]));
  const head: Cell[] = ["journal", "number", "date", "due", "partner", "partnerVat", "project", "totalExcl", "vat", "totalIncl", "reverseCharge", "communication", "status", "paid"].map((k) => t(`finances.csv.${k}`));
  const rows: Cell[][] = [head];
  for (const i of d.sales) {
    const pr = project(i.project_id);
    const p = partner(i.client_partner_id ?? pr?.client_partner_id ?? null);
    rows.push([journal.get(i.id) ?? "", i.number, i.issue_date, i.due_date, p?.name ?? "", p?.vat ?? "", pr ? `${pr.code} ${pr.name}`.trim() : "", num(i.total_excl), num(i.total_vat), num(i.total_incl), i.reverse_charge ? t("common.yes") : t("common.no"), i.structured_communication ?? "", t(`finances.invStatus.${i.status}`), num(i.paid_amount)]);
  }
  for (const s of d.purchases) {
    const p = partner(s.partner_id);
    const pr = project(s.project_id);
    rows.push([journal.get(s.id) ?? "", s.number, s.invoice_date, s.due_date, p?.name ?? "", p?.vat ?? "", pr ? `${pr.code} ${pr.name}`.trim() : "", num(s.total_excl), num(s.total_vat), num(s.total_incl), s.reverse_charge ? t("common.yes") : t("common.no"), "", t(`finances.supStatus.${s.status}`), num(s.paid_amount)]);
  }
  return toCsv(rows);
}

/** Texte d'une relance, selon son rang. Le texte se copie : aucun e-mail n'est envoyé par l'application. */
export function reminderText(inv: Invoice, org: Organization, client: Partner | undefined): { subject: string; body: string } {
  const level = Math.min(3, inv.reminder_count + 1);
  const vars = {
    client: client?.name ?? "",
    number: inv.number,
    date: fmtDate(inv.issue_date),
    due: fmtDate(inv.due_date),
    days: daysLate(inv.due_date, todayIso()),
    amount: fmtEur(num(inv.total_incl) - num(inv.paid_amount)),
    iban: formatIban(org.iban),
    communication: inv.structured_communication ?? "",
    org: org.name,
  };
  return { subject: t(`finances.reminder.subject${level}`, vars), body: t(`finances.reminder.body${level}`, vars) };
}
