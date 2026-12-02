// Factures types du bâtiment belge, partagées par les essais (ubl.test.mjs) et par le contrôle contre les règles
// officielles : `node src/modules/finances/ubl.samples.mjs <dossier>` écrit un fichier XML par facture type, à
// passer au schéma UBL 2.1 (xmllint) puis aux règles EN 16931 et Peppol BIS Billing 3.0 (feuilles XSLT officielles).
import { invoiceUbl } from "./ubl.ts";

export const seller = { name: "Démo Construct SRL", vat: "BE0123.456.749", address: "Rue du Chantier 1", postal_code: "4000", city: "Liège", country: "BE", email: "compta@demo-construct.be", phone: "+32 4 000 00 00", iban: "BE68 5390 0754 7034", bic: "GKCCBEBB", is_company: true };
export const company = { name: "Dupont & Fils <SRL>", vat: "BE 0403.170.701", address: "Avenue des Lilas 8", postal_code: "4020", city: "Liège", country: "BE", email: "info@dupont.example", is_company: true };
export const privateClient = { name: "M. et Mme Lambert", vat: "", address: "Rue des Lilas 8", postal_code: "4020", city: "Liège", country: "BE", is_company: false };

const RC = "Autoliquidation. En l'absence de contestation par écrit, dans un délai d'un mois à compter de la réception de la facture, le client est présumé reconnaître qu'il est un assujetti tenu au dépôt de déclarations périodiques.";
const R6 = "Taux de TVA : en l'absence de contestation par écrit, dans un délai d'un mois à compter de la réception de la facture, le client est présumé reconnaître que les travaux sont effectués à un bâtiment d'habitation de plus de dix ans.";

export const SAMPLES = [
  {
    name: "rénovation 6 % et 21 %, acompte déduit",
    doc: { number: "F-2026-0012", kind: "progress", issue_date: "2026-12-02", due_date: "2027-01-01", reverse_charge: false, structured_communication: "+++261/0000/00149+++", legal_mentions: R6, project_ref: "CH-2026-014", expected: { excl: 9353.42, vat: 899.61, incl: 10253.03 } },
    lines: [
      { label: "Gros œuvre : maçonnerie (situation n° 2)", unit: "%", quantity: 37.5, unit_price: 185.3333, vat_rate: 6 },
      { label: "Carrelage sol", unit: "m²", quantity: 42.35, unit_price: 38.9, vat_rate: 6 },
      { label: "Fourniture hors rénovation : abri de jardin", unit: "pce", quantity: 1, unit_price: 2100, vat_rate: 21 },
      { label: "Main-d'œuvre supplémentaire", unit: "h", quantity: 3.25, unit_price: 48, vat_rate: 21 },
      { label: "Déduction de l'acompte F-2026-0001", unit: "fft", quantity: -1, unit_price: 1500, vat_rate: 6 },
    ],
    seller, buyer: company, expectIncl: 10253.03,
  },
  {
    name: "autoliquidation cocontractant",
    doc: { number: "F-2026-0013", kind: "final", issue_date: "2026-12-02", due_date: "2027-01-01", reverse_charge: true, structured_communication: "+++261/0000/00250+++", legal_mentions: RC, project_ref: "CH-2026-020", expected: { excl: 12480.5, vat: 0, incl: 12480.5 } },
    lines: [
      { label: "Toiture : charpente et couverture", unit: "fft", quantity: 1, unit_price: 9980.5, vat_rate: 21 },
      { label: "Isolation", unit: "m2", quantity: 100, unit_price: 25, vat_rate: 6 },
    ],
    seller, buyer: company, expectIncl: 12480.5,
  },
  {
    name: "acompte 30 % à 21 %",
    doc: { number: "F-2026-0001", kind: "deposit", issue_date: "2026-11-03", due_date: null, reverse_charge: false, structured_communication: "+++261/0000/00048+++", legal_mentions: "", project_ref: "", expected: { excl: 3333.33, vat: 700, incl: 4033.33 } },
    lines: [{ label: "Acompte de 30 % à la commande", unit: "fft", quantity: 1, unit_price: 3333.33, vat_rate: 21 }],
    seller, buyer: company, expectIncl: 4033.33,
  },
  {
    name: "note de crédit",
    doc: { number: "NC-2026-0001", kind: "credit_note", issue_date: "2026-12-02", due_date: null, reverse_charge: false, structured_communication: "+++269/0000/00140+++", legal_mentions: "", project_ref: "CH-2026-014", credited_number: "F-2026-0001", expected: { excl: -3333.33, vat: -700, incl: -4033.33 } },
    lines: [{ label: "Acompte de 30 % à la commande", unit: "fft", quantity: -1, unit_price: 3333.33, vat_rate: 21 }],
    seller, buyer: company, expectIncl: 4033.33,
  },
  {
    name: "ligne exonérée et ligne à 21 %",
    doc: { number: "F-2026-0014", kind: "final", issue_date: "2026-12-02", due_date: "2026-12-17", reverse_charge: false, structured_communication: "+++261/0000/00351+++", legal_mentions: "Exonéré de TVA, article 44 du Code de la TVA", project_ref: "CH-2026-021", expected: { excl: 1250, vat: 52.5, incl: 1302.5 } },
    lines: [
      { label: "Prestation exonérée", unit: "j", quantity: 2, unit_price: 500, vat_rate: 0 },
      { label: "Déplacement", unit: "fft", quantity: 1, unit_price: 250, vat_rate: 21 },
    ],
    seller, buyer: company, expectIncl: 1302.5,
  },
];

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop()) && process.argv[2]) {
  const { writeFileSync, mkdirSync } = await import("node:fs");
  mkdirSync(process.argv[2], { recursive: true });
  SAMPLES.forEach((s, i) => writeFileSync(`${process.argv[2]}/${i + 1}-${s.doc.number}.xml`, invoiceUbl(s.doc, s.lines, s.seller, s.buyer)));
  console.log(`${SAMPLES.length} fichiers écrits dans ${process.argv[2]}`);
}
