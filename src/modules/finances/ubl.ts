/**
 * Facture électronique : UBL 2.1 au profil Peppol BIS Billing 3.0 (norme EN 16931).
 * Fonctions pures, essayées par ubl.test.mjs (node --test) et contrôlées contre le schéma UBL 2.1 et les règles
 * officielles EN 16931 et Peppol (voir le rapport du module). Rien n'est transmis d'ici : ce fichier fabrique le
 * document et dit ce qui manque ; la transmission passe par un point d'accès Peppol agréé (peppol.ts).
 */
import { num, round2, type Party, type UblLine } from "./calc.ts";

export interface UblParty extends Party {
  is_company?: boolean;
  phone?: string;
}
export interface UblDocument {
  number: string;
  kind: string;
  issue_date: string;
  due_date: string | null;
  reverse_charge: boolean;
  structured_communication: string | null;
  legal_mentions: string;
  /** Référence du client (BT-10) : le chantier. Peppol exige une référence d'acheteur ou de commande. */
  project_ref: string;
  /** Note de crédit : numéro de la facture annulée. */
  credited_number?: string | null;
  /** Totaux enregistrés par la base (signés comme en base), pour vérifier que le fichier dit la même chose. */
  expected?: { excl: number; vat: number; incl: number };
}

// ----- Identifiants -----
const digits = (s: string) => (s ?? "").replace(/\D/g, "");
/** Numéro d'entreprise belge (BCE) : 10 chiffres, les deux derniers valent 97 − (les huit premiers modulo 97). */
export function belgianEnterpriseNumber(vat: string): string | null {
  let d = digits(vat);
  if (d.length === 9) d = `0${d}`;
  if (d.length !== 10 || !/^[01]/.test(d)) return null;
  return 97 - (Number(d.slice(0, 8)) % 97) === Number(d.slice(8)) ? d : null;
}
/** Numéro de TVA avec son préfixe de pays (BE0123456749). */
export function vatIdentifier(vat: string, country: string): string {
  const v = (vat ?? "").replace(/[\s.\-]/g, "").toUpperCase();
  if (!v) return "";
  return /^[A-Z]{2}/.test(v) ? v : `${(country || "BE").toUpperCase()}${v}`;
}
/** Schémas d'adresse électronique (liste EAS) des numéros de TVA par pays, pour les clients hors Belgique. */
const VAT_SCHEMES: Record<string, string> = { NL: "9944", FR: "9957", DE: "9930", LU: "9938", IT: "9906", ES: "9920", AT: "9914", PT: "9946" };

export interface Endpoint {
  scheme: string;
  id: string;
}
/**
 * Adresse Peppol d'une partie. Saisie explicite « 0208:0123456749 » d'abord ; sinon, pour une entreprise belge,
 * son numéro d'entreprise sous le schéma 0208 ; sinon son numéro de TVA sous le schéma de son pays.
 */
export function peppolEndpoint(p: UblParty): Endpoint | null {
  const explicit = (p.peppol_id ?? "").trim();
  const m = /^(\d{4}):(.+)$/.exec(explicit);
  if (m) return { scheme: m[1], id: m[2].trim() };
  const country = (p.country || "BE").toUpperCase();
  const vat = vatIdentifier(p.vat, country);
  const vatCountry = vat.slice(0, 2) || country;
  if (vatCountry === "BE" || (!vat && country === "BE")) {
    const n = belgianEnterpriseNumber(explicit || p.vat);
    return n ? { scheme: "0208", id: n } : null;
  }
  const scheme = VAT_SCHEMES[vatCountry];
  return scheme && vat ? { scheme, id: vat } : null;
}
export const endpointText = (e: Endpoint | null) => (e ? `${e.scheme}:${e.id}` : "");

// ----- Lignes et TVA -----
export type TaxCategory = "S" | "AE" | "E";
export interface UblCalcLine {
  label: string;
  unitCode: string;
  quantity: number;
  price: number;
  net: number;
  category: TaxCategory;
  rate: number;
}
export interface UblTaxGroup {
  category: TaxCategory;
  rate: number;
  base: number;
  vat: number;
}
export interface UblTotals {
  lines: UblCalcLine[];
  groups: UblTaxGroup[];
  excl: number;
  vat: number;
  incl: number;
}

/** Codes d'unité UN/ECE Rec. 20 des unités courantes du bâtiment ; C62 (« unité ») par défaut. */
const UNIT_CODES: Record<string, string> = {
  m: "MTR", ml: "MTR", mct: "MTR", m2: "MTK", "m²": "MTK", m3: "MTQ", "m³": "MTQ", h: "HUR", hr: "HUR", heure: "HUR", heures: "HUR",
  j: "DAY", jour: "DAY", jours: "DAY", kg: "KGM", t: "TNE", l: "LTR", "%": "P1", fft: "LS", ff: "LS", forfait: "LS", pce: "H87", pc: "H87", "pièce": "H87", u: "C62", ens: "SET",
};
export const unitCode = (unit: string) => UNIT_CODES[(unit ?? "").trim().toLowerCase()] ?? "C62";

/**
 * Lignes et totaux tels qu'ils figurent dans le fichier.
 * - Une note de crédit porte des montants positifs (en base, ses quantités sont négatives).
 * - Le prix unitaire n'est jamais négatif (règle BR-27) : une remise ou une déduction d'acompte passe par la quantité.
 * - La TVA se calcule par catégorie et par taux sur le total des lignes, arrondie au centime (règle BR-CO-17).
 * - Autoliquidation : toutes les lignes en catégorie AE à 0 %. Ligne à 0 % hors autoliquidation : exonérée (E).
 */
export function ublTotals(doc: Pick<UblDocument, "kind" | "reverse_charge">, lines: UblLine[]): UblTotals {
  const sign = doc.kind === "credit_note" ? -1 : 1;
  const out: UblCalcLine[] = lines.map((l) => {
    let quantity = sign * num(l.quantity);
    let price = num(l.unit_price);
    if (price < 0) {
      price = -price;
      quantity = -quantity;
    }
    const rate = num(l.vat_rate);
    const category: TaxCategory = doc.reverse_charge ? "AE" : rate === 0 ? "E" : "S";
    return { label: (l.label ?? "").trim(), unitCode: unitCode(l.unit), quantity, price, net: round2(quantity * price), category, rate: category === "S" ? rate : 0 };
  });
  const by = new Map<string, UblTaxGroup>();
  for (const l of out) {
    const key = `${l.category}|${l.rate}`;
    const g = by.get(key) ?? { category: l.category, rate: l.rate, base: 0, vat: 0 };
    g.base = round2(g.base + l.net);
    by.set(key, g);
  }
  const groups = [...by.values()].sort((a, b) => b.rate - a.rate || a.category.localeCompare(b.category));
  for (const g of groups) g.vat = g.category === "S" ? round2((g.base * g.rate) / 100) : 0;
  const excl = round2(groups.reduce((s, g) => s + g.base, 0));
  const vat = round2(groups.reduce((s, g) => s + g.vat, 0));
  return { lines: out, groups, excl, vat, incl: round2(excl + vat) };
}

// ----- Contrôle avant génération -----
export type UblIssueCode =
  | "number" | "issue_date" | "no_lines" | "line_label"
  | "seller_name" | "seller_number" | "seller_vat" | "seller_address"
  | "buyer_name" | "buyer_private" | "buyer_endpoint" | "buyer_vat" | "buyer_address" | "buyer_country"
  | "exemption_reason" | "totals" | "credited_number" | "iban" | "due_date";
export interface UblIssue {
  code: UblIssueCode;
  level: "error" | "warning";
  detail?: string;
}

/**
 * Ce qui empêche d'établir une facture Peppol valable (erreurs) et ce qu'il vaut mieux compléter (avertissements).
 * Chaque code a son texte français dans fr.ts (finances.ubl.issue.<code>).
 */
export function checkUbl(doc: UblDocument, lines: UblLine[], seller: UblParty, buyer: UblParty): UblIssue[] {
  const issues: UblIssue[] = [];
  const err = (code: UblIssueCode, detail?: string) => issues.push({ code, level: "error", detail });
  const warn = (code: UblIssueCode, detail?: string) => issues.push({ code, level: "warning", detail });
  const tot = ublTotals(doc, lines);

  if (!doc.number.trim()) err("number");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(doc.issue_date ?? "")) err("issue_date");
  if (lines.length === 0) err("no_lines");
  else if (tot.lines.some((l) => !l.label)) err("line_label");

  if (!seller.name.trim()) err("seller_name");
  if (!peppolEndpoint(seller)) err("seller_number", seller.vat);
  if (!seller.vat.trim()) err("seller_vat");
  if (!seller.address.trim() || !seller.postal_code.trim() || !seller.city.trim()) err("seller_address");

  if (!buyer.name.trim()) err("buyer_name");
  const endpoint = peppolEndpoint(buyer);
  if (!endpoint) {
    if (buyer.is_company === false && !buyer.vat.trim() && !(buyer.peppol_id ?? "").trim()) err("buyer_private");
    else err("buyer_endpoint", buyer.vat || buyer.peppol_id || "");
  }
  if (doc.reverse_charge && !buyer.vat.trim()) err("buyer_vat");
  if (!/^[A-Za-z]{2}$/.test(buyer.country || "BE")) err("buyer_country", buyer.country);
  if (!buyer.address.trim() || !buyer.postal_code.trim() || !buyer.city.trim()) warn("buyer_address");

  if (tot.groups.some((g) => g.category === "E") && !doc.legal_mentions.trim()) err("exemption_reason");
  if (doc.expected) {
    const sign = doc.kind === "credit_note" ? -1 : 1;
    const e = doc.expected;
    if (round2(sign * num(e.excl)) !== tot.excl || round2(sign * num(e.vat)) !== tot.vat || round2(sign * num(e.incl)) !== tot.incl) {
      err("totals", `${tot.excl.toFixed(2)} + ${tot.vat.toFixed(2)} = ${tot.incl.toFixed(2)}`);
    }
  }
  if (doc.kind === "credit_note" && !(doc.credited_number ?? "").trim()) warn("credited_number");
  if (doc.kind !== "credit_note" && !(seller.iban ?? "").trim()) warn("iban");
  if (doc.kind !== "credit_note" && !doc.due_date) warn("due_date");
  return issues;
}
export const ublBlocked = (issues: UblIssue[]) => issues.some((i) => i.level === "error");

// ----- Écriture du fichier -----
/** Texte XML : caractères de contrôle interdits retirés, caractères réservés échappés. */
const x = (s: unknown) =>
  String(s ?? "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const amt = (n: number) => (Object.is(n, -0) ? 0 : n).toFixed(2);
/** Nombre sans zéros inutiles ni notation scientifique (quantités, prix unitaires jusqu'à 6 décimales). */
const dec = (n: number) => {
  const s = (Math.round((n + (n < 0 ? -1e-12 : 1e-12)) * 1e6) / 1e6).toFixed(6).replace(/\.?0+$/, "");
  return s === "-0" || s === "" ? "0" : s;
};
const eur = (tag: string, n: number) => `<cbc:${tag} currencyID="EUR">${amt(n)}</cbc:${tag}>`;

function partyXml(tag: string, p: UblParty): string {
  const e = peppolEndpoint(p);
  const country = (p.country || "BE").toUpperCase();
  const vat = vatIdentifier(p.vat, country);
  const bce = belgianEnterpriseNumber(p.vat);
  return [
    `<cac:${tag}><cac:Party>`,
    e ? `<cbc:EndpointID schemeID="${x(e.scheme)}">${x(e.id)}</cbc:EndpointID>` : "",
    `<cac:PartyName><cbc:Name>${x(p.name)}</cbc:Name></cac:PartyName>`,
    `<cac:PostalAddress>`,
    p.address.trim() ? `<cbc:StreetName>${x(p.address.trim())}</cbc:StreetName>` : "",
    p.city.trim() ? `<cbc:CityName>${x(p.city.trim())}</cbc:CityName>` : "",
    p.postal_code.trim() ? `<cbc:PostalZone>${x(p.postal_code.trim())}</cbc:PostalZone>` : "",
    `<cac:Country><cbc:IdentificationCode>${x(country)}</cbc:IdentificationCode></cac:Country>`,
    `</cac:PostalAddress>`,
    vat ? `<cac:PartyTaxScheme><cbc:CompanyID>${x(vat)}</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>` : "",
    `<cac:PartyLegalEntity><cbc:RegistrationName>${x(p.name)}</cbc:RegistrationName>`,
    bce ? `<cbc:CompanyID schemeID="0208">${bce}</cbc:CompanyID>` : vat ? `<cbc:CompanyID>${x(vat)}</cbc:CompanyID>` : "",
    `</cac:PartyLegalEntity>`,
    p.email?.trim() || p.phone?.trim()
      ? `<cac:Contact>${p.phone?.trim() ? `<cbc:Telephone>${x(p.phone.trim())}</cbc:Telephone>` : ""}${p.email?.trim() ? `<cbc:ElectronicMail>${x(p.email.trim())}</cbc:ElectronicMail>` : ""}</cac:Contact>`
      : "",
    `</cac:Party></cac:${tag}>`,
  ].join("");
}

const REASON: Record<TaxCategory, string> = { S: "", AE: "Autoliquidation", E: "" };
function categoryXml(tag: string, c: TaxCategory, rate: number, exemption: string, withReason: boolean): string {
  const reason = c === "AE" ? `<cbc:TaxExemptionReasonCode>VATEX-EU-AE</cbc:TaxExemptionReasonCode><cbc:TaxExemptionReason>${REASON.AE}</cbc:TaxExemptionReason>` : c === "E" ? `<cbc:TaxExemptionReason>${x(exemption.slice(0, 500))}</cbc:TaxExemptionReason>` : "";
  return `<cac:${tag}><cbc:ID>${c}</cbc:ID><cbc:Percent>${dec(rate)}</cbc:Percent>${withReason ? reason : ""}<cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:${tag}>`;
}

/**
 * Facture ou note de crédit UBL 2.1, profil Peppol BIS Billing 3.0.
 * Appeler checkUbl() avant : ce fichier s'écrit quoi qu'il manque, mais il ne passera pas la validation du réseau.
 */
export function invoiceUbl(doc: UblDocument, lines: UblLine[], seller: UblParty, buyer: UblParty): string {
  const credit = doc.kind === "credit_note";
  const root = credit ? "CreditNote" : "Invoice";
  const tot = ublTotals(doc, lines);
  const mentions = doc.legal_mentions.trim();
  const iban = (seller.iban ?? "").replace(/\s/g, "").toUpperCase();
  const terms = credit ? (doc.credited_number ? `Note de crédit sur la facture ${doc.credited_number}` : "Note de crédit") : doc.due_date ? "" : "Paiement à la réception de la facture";
  const head = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<${root} xmlns="urn:oasis:names:specification:ubl:schema:xsd:${root}-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">`,
    `<cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0</cbc:CustomizationID>`,
    `<cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>`,
    `<cbc:ID>${x(doc.number)}</cbc:ID>`,
    `<cbc:IssueDate>${x(doc.issue_date)}</cbc:IssueDate>`,
    !credit && doc.due_date ? `<cbc:DueDate>${x(doc.due_date)}</cbc:DueDate>` : "",
    credit ? `<cbc:CreditNoteTypeCode>381</cbc:CreditNoteTypeCode>` : `<cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>`,
    mentions ? `<cbc:Note>${x(mentions)}</cbc:Note>` : "",
    `<cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>`,
    `<cbc:BuyerReference>${x(doc.project_ref.trim() || doc.number)}</cbc:BuyerReference>`,
    credit && doc.credited_number ? `<cac:BillingReference><cac:InvoiceDocumentReference><cbc:ID>${x(doc.credited_number)}</cbc:ID></cac:InvoiceDocumentReference></cac:BillingReference>` : "",
    partyXml("AccountingSupplierParty", seller),
    partyXml("AccountingCustomerParty", buyer),
    !credit && iban
      ? `<cac:PaymentMeans><cbc:PaymentMeansCode>30</cbc:PaymentMeansCode>${doc.structured_communication ? `<cbc:PaymentID>${x(doc.structured_communication)}</cbc:PaymentID>` : ""}<cac:PayeeFinancialAccount><cbc:ID>${x(iban)}</cbc:ID><cbc:Name>${x(seller.name)}</cbc:Name>${seller.bic?.trim() ? `<cac:FinancialInstitutionBranch><cbc:ID>${x(seller.bic.trim().toUpperCase())}</cbc:ID></cac:FinancialInstitutionBranch>` : ""}</cac:PayeeFinancialAccount></cac:PaymentMeans>`
      : "",
    terms ? `<cac:PaymentTerms><cbc:Note>${x(terms)}</cbc:Note></cac:PaymentTerms>` : "",
    `<cac:TaxTotal>${eur("TaxAmount", tot.vat)}`,
    ...tot.groups.map((g) => `<cac:TaxSubtotal>${eur("TaxableAmount", g.base)}${eur("TaxAmount", g.vat)}${categoryXml("TaxCategory", g.category, g.rate, mentions, true)}</cac:TaxSubtotal>`),
    `</cac:TaxTotal>`,
    `<cac:LegalMonetaryTotal>${eur("LineExtensionAmount", tot.excl)}${eur("TaxExclusiveAmount", tot.excl)}${eur("TaxInclusiveAmount", tot.incl)}${eur("PayableAmount", tot.incl)}</cac:LegalMonetaryTotal>`,
  ];
  const q = credit ? "CreditedQuantity" : "InvoicedQuantity";
  const body = tot.lines.map(
    (l, i) =>
      `<cac:${root}Line><cbc:ID>${i + 1}</cbc:ID><cbc:${q} unitCode="${l.unitCode}">${dec(l.quantity)}</cbc:${q}>${eur("LineExtensionAmount", l.net)}<cac:Item><cbc:Name>${x(l.label.slice(0, 200) || "-")}</cbc:Name>${categoryXml("ClassifiedTaxCategory", l.category, l.rate, "", false)}</cac:Item><cac:Price>${`<cbc:PriceAmount currencyID="EUR">${dec(l.price)}</cbc:PriceAmount>`}</cac:Price></cac:${root}Line>`,
  );
  return [...head, ...body, `</${root}>`].filter(Boolean).join("\n") + "\n";
}

/** Nom de fichier sûr d'un document (F-2026-0001.xml). */
export const ublFileName = (number: string) => `${(number || "facture").replace(/[^A-Za-z0-9._-]+/g, "-")}.xml`;
