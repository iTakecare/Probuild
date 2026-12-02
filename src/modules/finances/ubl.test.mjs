// Essais du fichier UBL (Peppol BIS Billing 3.0). Aucune dépendance : node --test src/modules/finances/ubl.test.mjs
// Les mêmes factures types sont contrôlées contre le schéma UBL 2.1 et les règles EN 16931 et Peppol (ubl.samples.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import { belgianEnterpriseNumber, checkUbl, invoiceUbl, peppolEndpoint, ublBlocked, ublTotals, unitCode, vatIdentifier } from "./ubl.ts";
import { round2 } from "./calc.ts";
import { SAMPLES, seller, company, privateClient } from "./ubl.samples.mjs";

const amount = (xml, tag) => [...xml.matchAll(new RegExp(`<cbc:${tag} currencyID="EUR">(-?[0-9.]+)</cbc:${tag}>`, "g"))].map((m) => Number(m[1]));
const cents = (n) => Math.round(n * 100);

test("numéro d'entreprise belge : dix chiffres et contrôle modulo 97", () => {
  assert.equal(belgianEnterpriseNumber("BE0123.456.749"), "0123456749");
  assert.equal(belgianEnterpriseNumber("BE 0403.170.701"), "0403170701");
  assert.equal(belgianEnterpriseNumber("403170701"), "0403170701");
  assert.equal(belgianEnterpriseNumber("BE0123456789"), null);
  assert.equal(belgianEnterpriseNumber(""), null);
  assert.equal(vatIdentifier("0123.456.749", "BE"), "BE0123456749");
  assert.equal(vatIdentifier("nl 8000.00.000 B01", "NL"), "NL800000000B01");
});

test("adresse Peppol : saisie explicite, sinon numéro d'entreprise (0208), sinon TVA du pays", () => {
  assert.deepEqual(peppolEndpoint(seller), { scheme: "0208", id: "0123456749" });
  assert.deepEqual(peppolEndpoint({ ...company, peppol_id: "9925:BE0403170701" }), { scheme: "9925", id: "BE0403170701" });
  assert.deepEqual(peppolEndpoint({ ...company, vat: "NL800000000B01", country: "NL" }), { scheme: "9944", id: "NL800000000B01" });
  assert.equal(peppolEndpoint(privateClient), null);
  assert.equal(peppolEndpoint({ ...company, vat: "BE0123456789" }), null);
});

test("unités : codes UN/ECE, « unité » par défaut", () => {
  assert.deepEqual(["m²", "M2", "fft", "h", "%", "pce", "palette"].map(unitCode), ["MTK", "MTK", "LS", "HUR", "P1", "H87", "C62"]);
});

for (const s of SAMPLES) {
  test(`facture type « ${s.name} » : aucune erreur de contrôle, totaux cohérents au centime`, () => {
    const issues = checkUbl(s.doc, s.lines, s.seller, s.buyer);
    assert.deepEqual(issues.filter((i) => i.level === "error"), []);
    const xml = invoiceUbl(s.doc, s.lines, s.seller, s.buyer);
    const t = ublTotals(s.doc, s.lines);
    // BR-CO-10 : somme des lignes = total des lignes ; BR-CO-13/15/16 : hors TVA, TVA comprise, à payer
    const lineNets = amount(xml, "LineExtensionAmount");
    const header = lineNets.shift();
    assert.equal(cents(lineNets.reduce((a, b) => a + b, 0)), cents(header));
    assert.equal(cents(amount(xml, "TaxExclusiveAmount")[0]), cents(header));
    const taxes = amount(xml, "TaxAmount");
    const taxTotal = taxes.shift();
    // BR-CO-14 : TVA du document = somme des TVA par catégorie
    assert.equal(cents(taxes.reduce((a, b) => a + b, 0)), cents(taxTotal));
    assert.equal(cents(amount(xml, "TaxInclusiveAmount")[0]), cents(header) + cents(taxTotal));
    assert.equal(cents(amount(xml, "PayableAmount")[0]), cents(header) + cents(taxTotal));
    // BR-CO-17 : TVA d'une catégorie = base × taux, au centime ; BR-S-8 : base = somme des lignes de la catégorie
    for (const g of t.groups) {
      assert.equal(g.vat, g.category === "S" ? round2((g.base * g.rate) / 100) : 0);
      assert.equal(cents(g.base), cents(t.lines.filter((l) => l.category === g.category && l.rate === g.rate).reduce((a, l) => a + l.net, 0)));
    }
    // PEPPOL-EN16931-R120 : montant d'une ligne = quantité × prix ; BR-27 : prix jamais négatif
    for (const l of t.lines) {
      assert.equal(l.net, round2(l.quantity * l.price));
      assert.ok(l.price >= 0);
    }
    // Les totaux du fichier sont ceux de la base (signe inversé pour une note de crédit)
    const sign = s.doc.kind === "credit_note" ? -1 : 1;
    assert.deepEqual([t.excl, t.vat, t.incl].map(cents), [s.doc.expected.excl, s.doc.expected.vat, s.doc.expected.incl].map((n) => cents(sign * n)));
    assert.equal(s.expectIncl, t.incl);
  });
}

test("rénovation 6 % et 21 % : une ventilation par taux, communication structurée et échéance", () => {
  const s = SAMPLES.find((x) => x.name === "rénovation 6 % et 21 %, acompte déduit");
  const xml = invoiceUbl(s.doc, s.lines, s.seller, s.buyer);
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<Invoice '));
  assert.ok(xml.includes("<cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0</cbc:CustomizationID>"));
  assert.ok(xml.includes('<cbc:EndpointID schemeID="0208">0123456749</cbc:EndpointID>'));
  assert.ok(xml.includes('<cbc:EndpointID schemeID="0208">0403170701</cbc:EndpointID>'));
  assert.ok(xml.includes('<cbc:CompanyID schemeID="0208">0123456749</cbc:CompanyID>'));
  assert.ok(xml.includes("<cbc:CompanyID>BE0123456749</cbc:CompanyID>"));
  assert.ok(xml.includes("<cbc:DueDate>2027-01-01</cbc:DueDate>"));
  assert.ok(xml.includes("<cbc:PaymentID>+++261/0000/00149+++</cbc:PaymentID>"));
  assert.ok(xml.includes("<cbc:ID>BE68539007547034</cbc:ID>"));
  assert.equal((xml.match(/<cac:TaxSubtotal>/g) ?? []).length, 2);
  assert.ok(xml.includes("<cbc:ID>S</cbc:ID><cbc:Percent>6</cbc:Percent>"));
  assert.ok(xml.includes("<cbc:ID>S</cbc:ID><cbc:Percent>21</cbc:Percent>"));
  // la déduction d'acompte : quantité négative, prix positif
  assert.ok(xml.includes('<cbc:InvoicedQuantity unitCode="LS">-1</cbc:InvoicedQuantity><cbc:LineExtensionAmount currencyID="EUR">-1500.00</cbc:LineExtensionAmount>'));
  assert.ok(xml.includes('<cbc:PriceAmount currencyID="EUR">185.3333</cbc:PriceAmount>'));
  assert.ok(xml.includes("Dupont &amp; Fils &lt;SRL&gt;"));
});

test("autoliquidation : une seule catégorie AE à 0 %, motif VATEX-EU-AE, même si les lignes portent des taux différents", () => {
  const s = SAMPLES.find((x) => x.name === "autoliquidation cocontractant");
  const xml = invoiceUbl(s.doc, s.lines, s.seller, s.buyer);
  assert.equal((xml.match(/<cac:TaxSubtotal>/g) ?? []).length, 1);
  assert.ok(xml.includes("<cbc:ID>AE</cbc:ID><cbc:Percent>0</cbc:Percent><cbc:TaxExemptionReasonCode>VATEX-EU-AE</cbc:TaxExemptionReasonCode><cbc:TaxExemptionReason>Autoliquidation</cbc:TaxExemptionReason>"));
  assert.ok(!xml.includes("<cbc:ID>S</cbc:ID>"));
  assert.deepEqual(amount(xml, "TaxAmount"), [0, 0]);
  assert.ok(checkUbl(s.doc, s.lines, s.seller, { ...s.buyer, vat: "" }).some((i) => i.code === "buyer_vat" && i.level === "error"));
});

test("note de crédit : montants positifs, facture annulée citée, pas d'échéance d'en-tête", () => {
  const s = SAMPLES.find((x) => x.name === "note de crédit");
  const xml = invoiceUbl(s.doc, s.lines, s.seller, s.buyer);
  assert.ok(xml.includes("<CreditNote "));
  assert.ok(xml.includes("<cbc:CreditNoteTypeCode>381</cbc:CreditNoteTypeCode>"));
  assert.ok(xml.includes("<cac:BillingReference><cac:InvoiceDocumentReference><cbc:ID>F-2026-0001</cbc:ID>"));
  assert.ok(xml.includes('<cbc:CreditedQuantity unitCode="LS">1</cbc:CreditedQuantity>'));
  assert.ok(!xml.includes("<cbc:DueDate>"));
  assert.ok(!xml.includes("<cac:PaymentMeans>"));
  assert.ok(amount(xml, "PayableAmount")[0] > 0);
});

test("contrôle : dit ce qui manque avant de fabriquer le fichier", () => {
  const s = SAMPLES[0];
  const codes = (doc, lines, sel, buy) => checkUbl(doc, lines, sel, buy).filter((i) => i.level === "error").map((i) => i.code);
  assert.deepEqual(codes(s.doc, s.lines, s.seller, privateClient), ["buyer_private"]);
  assert.deepEqual(codes(s.doc, s.lines, s.seller, { ...company, vat: "BE0123456789" }), ["buyer_endpoint"]);
  assert.deepEqual(codes(s.doc, s.lines, { ...seller, vat: "", address: "" }, s.buyer), ["seller_number", "seller_vat", "seller_address"]);
  assert.deepEqual(codes({ ...s.doc, number: "", issue_date: "" }, [], s.seller, s.buyer).slice(0, 3), ["number", "issue_date", "no_lines"]);
  assert.deepEqual(codes({ ...s.doc, expected: { excl: 1, vat: 0, incl: 1 } }, s.lines, s.seller, s.buyer), ["totals"]);
  // ligne à 0 % sans autoliquidation : exonération, dont le motif doit figurer dans les mentions
  const zero = [{ label: "Prestation exonérée", unit: "fft", quantity: 1, unit_price: 100, vat_rate: 0 }];
  assert.deepEqual(codes({ ...s.doc, legal_mentions: "", expected: undefined }, zero, s.seller, s.buyer), ["exemption_reason"]);
  assert.ok(invoiceUbl({ ...s.doc, legal_mentions: "Exonéré, art. 44 du Code TVA" }, zero, s.seller, s.buyer).includes("<cbc:ID>E</cbc:ID><cbc:Percent>0</cbc:Percent><cbc:TaxExemptionReason>Exonéré, art. 44 du Code TVA</cbc:TaxExemptionReason>"));
  const warnings = checkUbl({ ...s.doc, due_date: null }, s.lines, { ...seller, iban: "" }, { ...company, address: "" }).filter((i) => i.level === "warning").map((i) => i.code);
  assert.deepEqual(warnings, ["buyer_address", "iban", "due_date"]);
  assert.equal(ublBlocked(checkUbl(s.doc, s.lines, s.seller, s.buyer)), false);
  assert.equal(ublBlocked(checkUbl(s.doc, s.lines, s.seller, privateClient)), true);
});
