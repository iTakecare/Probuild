// Essais de l'export comptable et de l'archive ZIP. Aucune dépendance : node --test src/modules/finances/compta.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_ACCOUNTING, accountingSettings, detectRate, entriesCsv, exportSummary, purchaseEntry, saleEntry, selectPeriod, thirdRef, winbooksAct, winbooksCsf, winbooksDocNumbers, winbooksPeriod } from "./accounting.ts";
import { DEFAULT_PEPPOL, peppolSettings, peppolState } from "./peppol.ts";
import { crc32, zipStore } from "./zip.ts";

const S = accountingSettings({ sales_vat: { rc: "CC" }, purchases_vat: { rc: "CC" } });
const client = { id: "c1c1c1c1-0000-4000-8000-000000000001", name: "Dupont & Fils SRL", vat: "BE 0403.170.701", address: "Avenue des Lilas 8", postal_code: "4020", city: "Liège", country: "BE", is_company: true };
const sub = { id: "f2f2f2f2-0000-4000-8000-000000000002", name: "Toitures \"Dubois\"", vat: "BE0123.456.749", address: "Rue du Toit 3", postal_code: "4100", city: "Seraing", country: "BE", is_company: true };
const balance = (e) => Math.round(e.postings.reduce((s, p) => s + p.amount, 0) * 100);

const sale = {
  id: "i1", number: "F-2026-0012", kind: "progress", issue_date: "2026-12-02", due_date: "2027-01-01", total_excl: 9353.42, total_vat: 899.61, total_incl: 10253.03, reverse_charge: false, structured_communication: "+++261/0000/00149+++", partner: client, project: "CH-2026-014",
  lines: [
    { quantity: 37.5, unit_price: 185.3333, vat_rate: 6 },
    { quantity: 42.35, unit_price: 38.9, vat_rate: 6 },
    { quantity: 1, unit_price: 2100, vat_rate: 21 },
    { quantity: 3.25, unit_price: 48, vat_rate: 21 },
    { quantity: -1, unit_price: 1500, vat_rate: 6, deducts_invoice_id: "i0" },
  ],
};

test("réglages : valeurs proposées complétées par ce que l'entreprise a enregistré", () => {
  assert.deepEqual(accountingSettings(null), DEFAULT_ACCOUNTING);
  const s = accountingSettings({ sales_journal: " V1 ", sales_account: 7, fiscal_year_start: 7, sales_vat: { r21: "211400" }, inconnu: "x" });
  assert.equal(s.sales_journal, "V1");
  assert.equal(s.sales_account, "700000");
  assert.equal(s.fiscal_year_start, 7);
  assert.deepEqual(s.sales_vat, { r21: "211400", r12: "12", r6: "6", r0: "0", rc: "" });
  assert.equal("inconnu" in s, false);
  assert.equal(accountingSettings({ fiscal_year_start: 13 }).fiscal_year_start, 1);
  assert.deepEqual(peppolSettings({ provider: "pirate", participant_id: " 0208:0123456749 " }), { ...DEFAULT_PEPPOL, participant_id: "0208:0123456749" });
  assert.equal(peppolSettings({ provider: "billit" }).provider, "billit");
});

test("vente à deux taux avec acompte déduit : client au débit, ventes, acomptes et TVA au crédit, équilibre au centime", () => {
  const e = saleEntry(sale, S);
  assert.equal(balance(e), 0);
  assert.deepEqual(e.issues, []);
  assert.deepEqual([e.journal, e.dbktype, e.excl, e.vat, e.incl], ["VEN", 2, 9353.42, 899.61, 10253.03]);
  assert.deepEqual(e.postings.map((p) => [p.type, p.account, p.amount, p.vat_code, p.vat_base]), [
    ["third", "400000", 10253.03, "", 9353.42],
    ["general", "700000", -8597.42, "6", 0],
    ["general", "700000", -2256, "21", 0],
    ["general", "460000", 1500, "6", 0],
    ["vat", "451000", -473.76, "21", 2256],
    ["vat", "451000", -425.85, "6", 7097.42],
  ]);
  assert.equal(e.third_ref, "0403170701");
});

test("facture d'acompte au compte des acomptes ; note de crédit : signes inversés, journal des notes de crédit", () => {
  const dep = saleEntry({ ...sale, id: "i0", number: "F-2026-0001", kind: "deposit", total_excl: 3333.33, total_vat: 700, total_incl: 4033.33, lines: [{ quantity: 1, unit_price: 3333.33, vat_rate: 21, deposit: true }] }, S);
  assert.deepEqual(dep.postings.map((p) => [p.account, p.amount]), [["400000", 4033.33], ["460000", -3333.33], ["451000", -700]]);
  const nc = saleEntry({ ...sale, id: "n1", number: "NC-2026-0001", kind: "credit_note", total_excl: -3333.33, total_vat: -700, total_incl: -4033.33, lines: [{ quantity: -1, unit_price: 3333.33, vat_rate: 21, deposit: true }] }, S);
  assert.deepEqual([nc.journal, nc.dbktype], ["NCV", 3]);
  assert.deepEqual(nc.postings.map((p) => [p.account, p.amount]), [["400000", -4033.33], ["460000", 3333.33], ["451000", 700]]);
  assert.equal(balance(nc), 0);
});

test("autoliquidation : pas de TVA, base déclarée sous le code cocontractant ; code non réglé signalé", () => {
  const rc = { ...sale, id: "i2", number: "F-2026-0013", reverse_charge: true, total_excl: 12480.5, total_vat: 0, total_incl: 12480.5, lines: [{ quantity: 1, unit_price: 9980.5, vat_rate: 21 }, { quantity: 100, unit_price: 25, vat_rate: 6 }] };
  const e = saleEntry(rc, S);
  assert.equal(balance(e), 0);
  assert.deepEqual(e.postings.at(-1), { type: "vat0", account: "", amount: 0, vat_code: "CC", vat_base: 12480.5 });
  assert.deepEqual(e.issues, []);
  assert.deepEqual(saleEntry(rc, accountingSettings({})).issues, ["vat_code_missing"]);
});

test("écart entre les lignes et les totaux enregistrés, client manquant : signalés, jamais corrigés en silence", () => {
  assert.deepEqual(saleEntry({ ...sale, total_incl: 10253.04, partner: null }, S).issues, ["totals", "third_missing"]);
});

test("achats : charge selon la nature, TVA déductible, taux retrouvé d'après les totaux", () => {
  assert.deepEqual([detectRate(1000, 210), detectRate(1000, 60), detectRate(333.33, 70), detectRate(1000, 0), detectRate(1000, 150)], [21, 6, 21, 0, null]);
  const p = { id: "s1", number: "2026/118", kind: "subcontractor", invoice_date: "2026-12-05", due_date: "2027-01-04", total_excl: 4200, total_vat: 882, total_incl: 5082, reverse_charge: false, partner: sub, project: "CH-2026-014" };
  const e = purchaseEntry(p, S);
  assert.equal(balance(e), 0);
  assert.deepEqual(e.postings.map((x) => [x.type, x.account, x.amount, x.vat_code, x.vat_base]), [["third", "440000", -5082, "", 4200], ["general", "603000", 4200, "21", 0], ["vat", "411000", 882, "21", 4200]]);
  assert.deepEqual([e.journal, e.dbktype, e.issues.length], ["ACH", 0, 0]);
  const rc = purchaseEntry({ ...p, id: "s2", reverse_charge: true, total_vat: 0, total_incl: 4200 }, S);
  assert.deepEqual(rc.postings.map((x) => [x.type, x.amount, x.vat_code]), [["third", -4200, ""], ["general", 4200, "CC"], ["vat0", 0, "CC"]]);
  const mixed = purchaseEntry({ ...p, id: "s3", kind: "materials", total_vat: 500, total_incl: 4700 }, S);
  assert.deepEqual(mixed.issues, ["vat_rate_unknown", "vat_code_missing"]);
  assert.equal(mixed.postings[1].account, "600000");
  assert.equal(balance(mixed), 0);
  const credit = purchaseEntry({ ...p, id: "s4", kind: "other", total_excl: -100, total_vat: -21, total_incl: -121 }, S);
  assert.deepEqual([credit.journal, credit.dbktype, credit.postings[1].account, balance(credit)], ["NCA", 1, "610000", 0]);
});

test("période : ventes numérotées (annulées comprises), achats validés ou payés ; le reste est compté à part", () => {
  const inv = [
    { number: "F-2026-0002", status: "sent", issue_date: "2026-12-10" },
    { number: "F-2026-0001", status: "cancelled", issue_date: "2026-12-01" },
    { number: "", status: "draft", issue_date: null },
    { number: "F-2026-0003", status: "paid", issue_date: "2027-01-02" },
  ];
  const sup = [
    { status: "approved", invoice_date: "2026-12-31" },
    { status: "received", invoice_date: "2026-12-15" },
    { status: "cancelled", invoice_date: "2026-12-15" },
    { status: "paid", invoice_date: null },
    { status: "paid", invoice_date: "2026-11-30" },
  ];
  const r = selectPeriod(inv, sup, "2026-12-01", "2026-12-31");
  assert.deepEqual(r.sales.map((i) => i.number), ["F-2026-0001", "F-2026-0002"]);
  assert.deepEqual([r.purchases.length, r.pendingPurchases, r.undatedPurchases], [1, 1, 1]);
});

test("tiers : numéro d'entreprise, sinon TVA, sinon code tiré de la fiche", () => {
  assert.equal(thirdRef(client), "0403170701");
  assert.equal(thirdRef({ ...client, vat: "NL800000000B01" }), "00000000B01".slice(-10));
  assert.equal(thirdRef({ ...client, vat: "" }), "TC1C1C1C10");
  assert.equal(thirdRef(null), "");
});

test("fichier des écritures : une ligne par mouvement, débit et crédit séparés, total équilibré", () => {
  const entries = [saleEntry(sale, S)];
  const csv = entriesCsv(entries, { head: ["Journal", "Pièce", "Date", "Échéance", "Compte", "Tiers", "Nom", "Libellé", "Débit", "Crédit", "Code TVA", "Base TVA"], third: "", vat: "TVA", vatBase: "Base" });
  const rows = csv.trim().split("\r\n").slice(1).map((l) => l.split(";"));
  assert.equal(rows.length, 6);
  assert.deepEqual(rows[0].slice(0, 7), ["VEN", "F-2026-0012", "2026-12-02", "2027-01-01", "400000", "0403170701", "Dupont & Fils SRL"]);
  const total = (i) => Math.round(rows.reduce((s, r) => s + Number((r[i] || "0").replace(",", ".")), 0) * 100);
  assert.equal(total(8), total(9));
  assert.equal(rows[5][10], "6");
  assert.equal(rows[5][11], "7097,42");
});

test("WinBooks ACT : 36 champs par ligne, pièce numérique, période, montants signés, enregistrements 1, 3 et 4", () => {
  const rc = saleEntry({ ...sale, id: "i2", number: "F-2026-0013", reverse_charge: true, total_excl: 100, total_vat: 0, total_incl: 100, lines: [{ quantity: 1, unit_price: 100, vat_rate: 21 }] }, S);
  const buy = purchaseEntry({ id: "s1", number: "2026/118", kind: "subcontractor", invoice_date: "2026-12-05", due_date: null, total_excl: 4200, total_vat: 882, total_incl: 5082, reverse_charge: false, partner: sub, project: "" }, S);
  const entries = [saleEntry(sale, S), rc, buy];
  assert.deepEqual([...winbooksDocNumbers(entries).values()], ["20260012", "20260013", "26120001"]);
  assert.deepEqual([winbooksPeriod("2026-12-02", 1), winbooksPeriod("2026-12-02", 7), winbooksPeriod("2026-07-01", 7)], ["12", "06", "01"]);
  const lines = winbooksAct(entries, S).trimEnd().split("\r\n");
  assert.equal(lines.length, 6 + 3 + 3);
  // un champ texte peut contenir une virgule : on compte les champs en respectant les guillemets
  const fields = (l) => l.match(/("[^"]*"|[^,]*)(,|$)/g).slice(0, -1).map((f) => f.replace(/,$/, ""));
  for (const l of lines) assert.equal(fields(l).length, 36, l);
  const f0 = fields(lines[0]);
  assert.deepEqual(f0.slice(0, 13), ['"1"', '"VEN"', '"2"', '"20260012"', '""', '""', '"400000"', '"0403170701"', '""', '"12"', "20261202", "20261202", "20270101"]);
  assert.deepEqual(f0.slice(15, 19), ["0.00", "10253.03", "9353.42", '""']);
  assert.equal(f0[22], "899.61");
  const vat21 = fields(lines[4]);
  assert.deepEqual([vat21[0], vat21[4], vat21[6], vat21[16], vat21[17], vat21[18]], ['"3"', '"VAT"', '"451000"', "-473.76", "2256.00", '"21"']);
  const zero = fields(lines[8]);
  assert.deepEqual([zero[0], zero[16], zero[17], zero[18]], ['"4"', "0.00", "100.00", '"CC"']);
  const supplier = fields(lines[9]);
  assert.deepEqual([supplier[0], supplier[1], supplier[2], supplier[3], supplier[16], supplier[12]], ['"2"', '"ACH"', '"0"', '"26120001"', "-5082.00", "20261205"]);
  assert.ok(lines[9].includes('"2026/118 - Toitures  Dubois"') || lines[9].includes('"2026/118 - Toitures Dubois"'));
  // débit = crédit par pièce
  for (const doc of ["20260012", "20260013", "26120001"]) assert.equal(Math.round(lines.map(fields).filter((f) => f[3] === `"${doc}"`).reduce((s, f) => s + Number(f[16]), 0) * 100), 0);
});

test("WinBooks CSF : une fiche par tiers, 23 champs, client 1 et fournisseur 2", () => {
  const buy = purchaseEntry({ id: "s1", number: "A1", kind: "materials", invoice_date: "2026-12-05", due_date: null, total_excl: 100, total_vat: 21, total_incl: 121, reverse_charge: false, partner: sub, project: "" }, S);
  const lines = winbooksCsf([saleEntry(sale, S), saleEntry({ ...sale, id: "i9" }, S), buy], S).trimEnd().split("\r\n");
  assert.equal(lines.length, 2);
  assert.ok(lines[0].startsWith('"0403170701","1","Dupont & Fils SRL",'));
  assert.ok(lines[1].startsWith('"0123456749","2","Toitures Dubois",'));
  for (const l of lines) assert.equal(l.split('","').length, 23);
});

test("résumé d'export : compte les pièces, les montants, les points à vérifier et les réglages vides", () => {
  const entries = [saleEntry(sale, S), saleEntry({ ...sale, id: "i3", partner: null }, S)];
  const r = exportSummary(entries, { ...S, sales_journal: "" });
  assert.deepEqual([r.sales, r.purchases, r.salesExcl], [2, 0, 18706.84]);
  assert.deepEqual(r.issues.map((i) => i.code), ["third_missing"]);
  assert.deepEqual(r.missing, ["sales_journal"]);
});

test("Peppol : une facture prête n'est jamais dite transmise", () => {
  const row = (status, created_at, invoice_id = "i1") => ({ invoice_id, direction: "out", status, created_at });
  assert.equal(peppolState([], "i1"), "none");
  assert.equal(peppolState([row("queued", "2026-12-02T10:00:00Z")], "i1"), "ready");
  assert.equal(peppolState([row("failed", "2026-12-02T11:00:00Z"), row("queued", "2026-12-02T10:00:00Z")], "i1"), "failed");
  assert.equal(peppolState([row("sent", "2026-12-02T10:00:00Z"), row("queued", "2026-12-02T12:00:00Z")], "i1"), "sent");
  assert.equal(peppolState([row("delivered", "2026-12-02T10:00:00Z", "i2")], "i1"), "none");
});

test("archive ZIP : signatures, somme de contrôle, noms en UTF-8, doublons renommés", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
  const zip = zipStore([{ name: "ventes/F-2026-0001.xml", data: "<Invoice/>" }, { name: "ventes/F-2026-0001.xml", data: "<Invoice/>" }, { name: "achats/réf é.pdf", data: new Uint8Array([1, 2, 3]) }], new Date(2026, 11, 2, 10, 30, 0));
  const view = new DataView(zip.buffer);
  assert.equal(view.getUint32(0, true), 0x04034b50);
  const end = zip.length - 22;
  assert.equal(view.getUint32(end, true), 0x06054b50);
  assert.equal(view.getUint16(end + 10, true), 3);
  const text = new TextDecoder().decode(zip);
  assert.ok(text.includes("ventes/F-2026-0001.xml") && text.includes("ventes/F-2026-0001-2.xml") && text.includes("achats/réf é.pdf"));
  assert.equal(view.getUint32(14, true), crc32(new TextEncoder().encode("<Invoice/>")));
});
