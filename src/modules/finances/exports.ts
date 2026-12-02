/** Documents sortants : facture imprimable, fichier UBL, export comptable, texte de relance. */
import type { Organization, Partner, Project } from "@/domain/types";
import { fmtDate, fmtEur, todayIso } from "@/lib/format";
import { t } from "@/i18n";
import { daysLate, invoiceHtml, invoiceUbl, num, toCsv, type Cell, type Party, type PrintLabels } from "./calc";
import type { Invoice, InvoiceLine, SupplierInvoice } from "./types";

const sellerOf = (org: Organization): Party => ({ name: org.name, vat: org.vat, address: org.address, postal_code: org.postal_code, city: org.city, country: org.country || "BE", email: org.email, iban: org.iban, bic: org.bic });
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

export function invoiceUblFile(inv: Invoice, lines: InvoiceLine[], org: Organization, client: Partner | undefined, project: Project, creditedNumber: string | null): string {
  return invoiceUbl(
    { number: inv.number, kind: inv.kind, issue_date: inv.issue_date ?? todayIso(), due_date: inv.due_date, reverse_charge: inv.reverse_charge, structured_communication: inv.structured_communication, legal_mentions: inv.legal_mentions, project_ref: project.code || project.name, credited_number: creditedNumber },
    lines,
    sellerOf(org),
    buyerOf(client),
  );
}

/** Export comptable générique : une ligne par facture émise ou reçue (journal des ventes VEN, des achats ACH). */
export function accountingCsv(invoices: Invoice[], supplierInvoices: SupplierInvoice[], partners: Partner[], projects: Project[]): string {
  const partner = (id: string | null) => partners.find((p) => p.id === id);
  const project = (id: string | null) => projects.find((p) => p.id === id);
  const head: Cell[] = ["journal", "number", "date", "due", "partner", "partnerVat", "project", "totalExcl", "vat", "totalIncl", "reverseCharge", "communication", "status", "paid"].map((k) => t(`finances.csv.${k}`));
  const rows: Cell[][] = [head];
  for (const i of invoices.filter((x) => x.number).sort((a, b) => a.number.localeCompare(b.number))) {
    const p = partner(i.client_partner_id);
    const pr = project(i.project_id);
    rows.push(["VEN", i.number, i.issue_date, i.due_date, p?.name ?? "", p?.vat ?? "", pr ? `${pr.code} ${pr.name}`.trim() : "", num(i.total_excl), num(i.total_vat), num(i.total_incl), i.reverse_charge ? t("common.yes") : t("common.no"), i.structured_communication ?? "", t(`finances.invStatus.${i.status}`), num(i.paid_amount)]);
  }
  for (const s of supplierInvoices.filter((x) => x.status !== "cancelled")) {
    const p = partner(s.partner_id);
    const pr = project(s.project_id);
    rows.push(["ACH", s.number, s.invoice_date, s.due_date, p?.name ?? "", p?.vat ?? "", pr ? `${pr.code} ${pr.name}`.trim() : "", num(s.total_excl), num(s.total_vat), num(s.total_incl), s.reverse_charge ? t("common.yes") : t("common.no"), "", t(`finances.supStatus.${s.status}`), num(s.paid_amount)]);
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
    iban: org.iban,
    communication: inv.structured_communication ?? "",
    org: org.name,
  };
  return { subject: t(`finances.reminder.subject${level}`, vars), body: t(`finances.reminder.body${level}`, vars) };
}
