// Essais des calculs du module Finances. Aucune dépendance : node --test src/modules/finances/calc.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  round2, vatBreakdown, invoiceTotals, structuredCommunication, isValidStructuredCommunication, depositLine, progressLines, finalLines,
  depositDeduction, margins, financialAlerts, cashForecast, daysLate, toCsv, invoiceUbl, invoiceHtml,
} from "./calc.ts";

test("arrondi au centime, demi vers l'extérieur", () => {
  assert.equal(round2(1.005), 1.01);
  assert.equal(round2(2.675), 2.68);
  assert.equal(round2(-1.005), -1.01);
  assert.equal(round2(0.1 + 0.2), 0.3);
});

test("TVA 6 % et 21 % : calcul par taux, pas ligne par ligne", () => {
  const lines = [
    { quantity: 3, unit_price: 33.33, vat_rate: 21 },
    { quantity: 1, unit_price: 0.02, vat_rate: 21 },
    { quantity: 10, unit_price: 12.5, vat_rate: 6 },
  ];
  const g = vatBreakdown(lines);
  assert.deepEqual(g, [{ rate: 21, base: 100.01, vat: 21 }, { rate: 6, base: 125, vat: 7.5 }]);
  const t = invoiceTotals(lines);
  assert.deepEqual([t.excl, t.vat, t.incl], [225.01, 28.5, 253.51]);
});

test("autoliquidation : aucune TVA, le total à payer est le hors TVA", () => {
  const t = invoiceTotals([{ quantity: 1, unit_price: 1000, vat_rate: 21 }], true);
  assert.deepEqual([t.excl, t.vat, t.incl], [1000, 0, 1000]);
});

test("note de crédit : montants négatifs", () => {
  const t = invoiceTotals([{ quantity: -1, unit_price: 100, vat_rate: 21 }]);
  assert.deepEqual([t.excl, t.vat, t.incl], [-100, -21, -121]);
});

test("communication structurée : format et contrôle modulo 97", () => {
  const c = structuredCommunication(2026, 1, 1);
  assert.equal(c, "+++261/0000/00149+++"); // 2610000001 mod 97 = 49
  assert.ok(isValidStructuredCommunication(c));
  assert.ok(!isValidStructuredCommunication("+++261/0000/00150+++"));
  assert.ok(!isValidStructuredCommunication("+++261/0000/001+++"));
  // reste nul : le contrôle vaut 97
  let found = 0;
  for (let n = 1; n < 400 && !found; n++) if (BigInt(`261${String(n).padStart(7, "0")}`) % 97n === 0n) found = n;
  assert.ok(found > 0);
  assert.ok(structuredCommunication(2026, 1, found).endsWith("97+++"));
  assert.ok(isValidStructuredCommunication(structuredCommunication(2026, 1, found)));
  // tous les numéros d'une série donnent une communication valide et distincte
  const seen = new Set();
  for (let n = 1; n <= 500; n++) {
    const s = structuredCommunication(2027, 9, n);
    assert.ok(isValidStructuredCommunication(s));
    seen.add(s);
  }
  assert.equal(seen.size, 500);
});

test("acompte : pourcentage du prix de vente", () => {
  const l = depositLine(27983.45, 30, 6, "Acompte 30 %");
  assert.equal(l.unit_price, 8395.04);
  assert.equal(invoiceTotals([l]).incl, 8898.74);
});

const items = [
  { id: "a", lot_id: "L1", label: "Démolition", quantity: 1, unit_price: 1000, vat_rate: 21 },
  { id: "b", lot_id: "L1", label: "Évacuation", quantity: 4, unit_price: 123.4567, vat_rate: 21 },
  { id: "c", lot_id: "L2", label: "Câblage", quantity: 10, unit_price: 50, vat_rate: 6 },
];

test("situations cumulées : on ne facture que ce qui s'ajoute", () => {
  const s1 = progressLines(items, { a: 50, b: 25, c: 0 }, {});
  assert.equal(s1.length, 2);
  assert.deepEqual(s1.map((l) => [l.item_id, l.quantity, l.progress_pct]), [["a", 50, 50], ["b", 25, 25]]);
  assert.equal(invoiceTotals(s1).excl, 623.46); // 500 + 25 % de 493,83
  // deuxième situation : a passe à 80 %, b reste à 25 %, c démarre à 40 %
  const s2 = progressLines(items, { a: 80, b: 25, c: 40 }, { a: 50, b: 25 });
  assert.deepEqual(s2.map((l) => [l.item_id, l.quantity]), [["a", 30], ["c", 40]]);
  assert.equal(invoiceTotals(s2).excl, 500); // 300 + 200
  // un avancement revu à la baisse ne crée pas de ligne négative
  assert.equal(progressLines(items, { a: 40 }, { a: 50 }).length, 0);
});

test("facture finale : le reste de chaque poste, et le total des factures égale le marché", () => {
  const s1 = progressLines(items, { a: 50, b: 25 }, {});
  const s2 = progressLines(items, { a: 80, b: 25, c: 40 }, { a: 50, b: 25 });
  const fin = finalLines(items, { a: 80, b: 25, c: 40 });
  assert.deepEqual(fin.map((l) => l.quantity), [20, 75, 60]);
  const total = invoiceTotals(s1).excl + invoiceTotals(s2).excl + invoiceTotals(fin).excl;
  assert.ok(Math.abs(total - (1000 + 493.83 + 500)) < 0.02);
});

test("déduction d'acompte : jamais plus que le reste de l'acompte ni que la facture", () => {
  assert.equal(depositDeduction(3000, 0, 5000), 3000);
  assert.equal(depositDeduction(3000, 2500, 5000), 500);
  assert.equal(depositDeduction(3000, 0, 1200), 1200);
  assert.equal(depositDeduction(3000, 3000, 1200), 0);
});

test("marges : prévue sur le budget, réelle sur les coûts réels, avenants validés compris", () => {
  const m = margins({ quote_total: 100000, change_orders_sale: 5000, budget_cost: 70000, change_orders_cost: 3000, committed_subcontractors: 60000, committed_materials: 12000, committed_labor: 6000, supplier_invoiced: 20000, invoiced_excl: 40000, invoiced_incl: 48400, collected_incl: 24200, actual_cost: 78000 });
  assert.equal(m.sale, 105000);
  assert.equal(m.plannedCost, 73000);
  assert.equal(m.plannedMargin, 32000);
  assert.equal(m.plannedMarginPct, 30.48);
  assert.equal(m.actualMargin, 27000);
  assert.equal(m.actualMarginPct, 25.71);
  assert.equal(m.toInvoice, 65000);
  assert.equal(m.outstanding, 24200);
  assert.equal(m.overrunPct, 6.85);
  assert.equal(margins({ quote_total: 0, change_orders_sale: 0, budget_cost: 0, change_orders_cost: 0, committed_subcontractors: 0, committed_materials: 0, supplier_invoiced: 0 }).plannedMarginPct, null);
});

test("alertes : dépassement de budget au-delà de 5 %, marge sous 12 %, échéance dépassée", () => {
  const base = { quote_total: 100000, change_orders_sale: 0, budget_cost: 80000, change_orders_cost: 0, committed_subcontractors: 0, committed_materials: 0, supplier_invoiced: 0 };
  assert.deepEqual(financialAlerts({ ...base, actual_cost: 83000 }), []);
  assert.deepEqual(financialAlerts({ ...base, actual_cost: 85000 }).map((a) => a.kind), ["budget_overrun"]);
  const hard = financialAlerts({ ...base, actual_cost: 101000, overdue_incl: 1200 });
  assert.deepEqual(hard.map((a) => [a.kind, a.severity]), [["budget_overrun", "bad"], ["margin_low", "bad"], ["overdue", "warn"]]);
});

test("trésorerie à 90 jours : tranches de 30 jours, retards en première tranche, au-delà ignoré", () => {
  const f = cashForecast(
    [{ due_date: "2026-11-20", amount: 1000 }, { due_date: "2026-12-20", amount: 2000 }, { due_date: "2027-01-15", amount: 4000 }, { due_date: "2027-04-01", amount: 9999 }, { due_date: null, amount: 50 }],
    [{ due_date: "2026-12-31", amount: 1500 }, { due_date: "2027-02-20", amount: 3000 }],
    "2026-12-02",
  );
  assert.deepEqual(f.buckets.map((b) => [b.inflow, b.outflow, b.net, b.cumulative]), [[3050, 1500, 1550, 1550], [4000, 0, 4000, 5550], [0, 3000, -3000, 2550]]);
  assert.equal(f.net, 2550);
  assert.equal(daysLate("2026-11-20", "2026-12-02"), 12);
  assert.equal(daysLate("2026-12-20", "2026-12-02"), 0);
  // bornes : J+30 est dans la première tranche, J+31 dans la deuxième, J+90 dans la troisième, J+91 dehors
  const edge = cashForecast([{ due_date: "2027-01-01", amount: 1 }, { due_date: "2027-01-02", amount: 10 }, { due_date: "2027-03-02", amount: 100 }, { due_date: "2027-03-03", amount: 1000 }], [], "2026-12-02");
  assert.deepEqual(edge.buckets.map((b) => b.inflow), [1, 10, 100]);
});

test("export CSV : point-virgule, virgule décimale, guillemets", () => {
  const csv = toCsv([["Numéro", "Tiers", "HTVA"], ["F-2026-0001", "Dupont; \"SRL\"", 1234.5], ["x", null, -3]]);
  assert.ok(csv.startsWith("﻿Numéro;Tiers;HTVA\r\n"));
  assert.ok(csv.includes('F-2026-0001;"Dupont; ""SRL""";1234,50\r\n'));
  assert.ok(csv.endsWith("x;;-3,00\r\n"));
});

const seller = { name: "Démo Construct SRL", vat: "BE0123.456.749", address: "Rue du Chantier 1", postal_code: "4000", city: "Liège", country: "BE", iban: "BE68 5390 0754 7034", bic: "GKCCBEBB" };
const buyer = { name: "M. & Mme Lambert <test>", vat: "", address: "Rue des Lilas 8", postal_code: "4020", city: "Liège", country: "BE" };

test("UBL : totaux cohérents, autoliquidation en catégorie AE, texte échappé", () => {
  const lines = [{ label: "Acompte", unit: "fft", quantity: 1, unit_price: 1000, vat_rate: 6 }];
  const xml = invoiceUbl({ number: "F-2026-0001", kind: "deposit", issue_date: "2026-12-02", due_date: "2027-01-01", reverse_charge: false, structured_communication: "+++261/0000/00149+++", legal_mentions: "", project_ref: "CH-01" }, lines, seller, buyer);
  assert.ok(xml.includes("<cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>"));
  assert.ok(xml.includes('<cbc:TaxAmount currencyID="EUR">60.00</cbc:TaxAmount>'));
  assert.ok(xml.includes('<cbc:PayableAmount currencyID="EUR">1060.00</cbc:PayableAmount>'));
  assert.ok(xml.includes('<cbc:EndpointID schemeID="0208">0123456749</cbc:EndpointID>'));
  assert.ok(xml.includes("<cbc:CompanyID>BE0123456749</cbc:CompanyID>"));
  assert.ok(xml.includes("M. &amp; Mme Lambert &lt;test&gt;"));
  assert.ok(xml.includes("<cbc:ID>BE68539007547034</cbc:ID>"));
  const rc = invoiceUbl({ number: "F-2026-0002", kind: "progress", issue_date: "2026-12-02", due_date: null, reverse_charge: true, structured_communication: null, legal_mentions: "Autoliquidation", project_ref: "" }, [{ label: "Travaux", unit: "%", quantity: 30, unit_price: 100, vat_rate: 21 }], seller, { ...buyer, vat: "BE0987654321" });
  assert.ok(rc.includes("<cbc:ID>AE</cbc:ID>"));
  assert.ok(rc.includes('<cbc:PayableAmount currencyID="EUR">3000.00</cbc:PayableAmount>'));
  const nc = invoiceUbl({ number: "NC-2026-0001", kind: "credit_note", issue_date: "2026-12-02", due_date: null, reverse_charge: false, structured_communication: null, legal_mentions: "", project_ref: "", credited_number: "F-2026-0001" }, [{ label: "Acompte", unit: "fft", quantity: -1, unit_price: 1000, vat_rate: 6 }], seller, buyer);
  assert.ok(nc.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<CreditNote '));
  assert.ok(nc.includes('<cbc:PayableAmount currencyID="EUR">1060.00</cbc:PayableAmount>'));
  assert.ok(nc.includes("<cbc:ID>F-2026-0001</cbc:ID>"));
});

test("document imprimable : montants, mentions et marque de brouillon", () => {
  const L = Object.fromEntries(["title", "number", "date", "due", "project", "client", "vatNumber", "description", "quantity", "unit", "unitPrice", "vatRate", "amount", "totalExcl", "vat", "totalIncl", "payment", "communication", "iban", "draft", "reverseCharge"].map((k) => [k, k.toUpperCase()]));
  const html = invoiceHtml({ number: "F-2026-0001", issue_date: "02/12/2026", due_date: "01/01/2027", reverse_charge: false, structured_communication: "+++261/0000/00149+++", legal_mentions: "Mention <légale>", project: "CH-01", draft: true }, [{ label: "Acompte", unit: "fft", quantity: 1, unit_price: 1000, vat_rate: 6 }], seller, buyer, L);
  assert.ok(html.includes("+++261/0000/00149+++"));
  assert.ok(html.includes("Mention &lt;légale&gt;"));
  assert.ok(html.includes('class="draft"'));
  assert.ok(/1[\s  .]?060,00/.test(html));
});
