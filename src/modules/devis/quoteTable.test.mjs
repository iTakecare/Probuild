// Essais de la lecture d'un devis PDF sans en-tête complet. Aucune dépendance : node --test src/modules/devis/quoteTable.test.mjs
// Les textes positionnés sont fabriqués : ils reprennent la structure d'un devis sorti d'un tableur (libellés alignés
// en bas de cellule, titres de lot centrés, sous-titres en italique, total de ligne arrondi), pas un document réel.
import test from "node:test";
import assert from "node:assert/strict";
import { QUOTE_HEADER, cellNumber, decimalsOf, pageLines, quoteGrid, reconcileTotal, splitLabel } from "./quoteTable.ts";

const BODY = "f2";
const BOLD = "f1";
const ITALIC = "f7";
// Colonnes du tableau : libellé à gauche (53), unité (278), puis quantité, prix et total alignés à droite.
const LEFT = 53;
const W = 4.6; // largeur moyenne d'un caractère
const t = (str, x, y, font = BODY) => ({ str, x, y, w: str.length * W, font });
const right = (str, x1, y, font = BODY) => t(str, x1 - str.length * W, y, font);
const item = (y, label, unit, q, pu, total) => [t(label, LEFT, y), t(unit, 278, y), right(q, 387, y), right(pu, 450, y), right(total, 519, y)];
const title = (y, str) => [t(str, 300 - (str.length * W) / 2, y, BOLD)];

const page1 = [
  // Bloc de l'entreprise et du client, au-dessus du tableau
  t("Entreprise Exemple SRL", 62, 720, "f3"),
  t("D E V I S", 318, 711, "f5"),
  t("Rue de l'Exemple 24", 62, 707, "f4"),
  t("Facturation:", 232, 638, BOLD),
  t("Chantier:", 387, 638, BOLD),
  t("Rue du Chantier 142", 232, 625),
  t("Rue du Chantier 142", 387, 625),
  t("Date : 27/03/2026", 62, 564, "f6"),
  // En-tête partiel : rien au-dessus des libellés ni des unités ; « Prix unitaire Total » est un seul texte
  t("Quantité", 335, 516, BOLD),
  t("Prix unitaire Total", 395, 516, BOLD),
  ...title(486, "Démolition"),
  ...item(471, "Démolition et évacuation", "pc", "1", "6 000,00 €", "6 000,00 €"),
  ...title(456, "Murs et cloisons"),
  // Libellé sur deux lignes, aligné en bas : la suite est AU-DESSUS de la ligne des chiffres
  t("Fourniture et pose cloison double metal stud +", LEFT, 440),
  ...item(426, "OSB 12mm + isolant 5cm (WC)", "m2", "10", "97,00 €", "931,20 €"),
  t("Fourniture et pose d'un plafond metal stud (ou", LEFT, 410),
  ...item(396, "lattage) hall", "m2", "12,5", "65,00 €", "812,50 €"),
  ...item(381, "Plafonnage nouveaux murs", "m2", "230", "22,00 €", "5 064,40 €"),
];
const page2 = [
  ...title(727, "Chauffage + Sanitaire"),
  t("Chauffage", LEFT, 712, ITALIC),
  // Long descriptif : le libellé est le premier paragraphe, la suite va dans la description
  t("Chaudière murale à condensation", LEFT, 690),
  t("Corps de chauffe et brûleur en inox", LEFT, 676),
  t("Interface tactile et intuitive avec affichage des", LEFT, 662),
  t("consommations", LEFT, 648),
  t("Raccordement électrique complet et mise en", LEFT, 634),
  ...item(620, "service.", "pc", "1", "5 357,43 €", "5 357,43 €"),
  t("Radiateur acier type 22 hauteur 600 raccordement", LEFT, 600),
  ...item(586, "à droite", "pc", "9", "576,65 €", "5 189,82 €"),
  t("Sanitaire", LEFT, 570, ITALIC),
  // Unité collée au libellé : un seul texte qui déborde dans la colonne des unités
  [t("WC suspendu blanc avec abattant fourniture et pose pc", LEFT, 555), right("3", 387, 555), right("111,93 €", 450, 555), right("335,80 €", 519, 555)],
  ...title(540, "Peinture"),
  ...item(525, "Remise en peinture maison", "m2", "430", "22,00 €", "9 460,00 €"),
  // Bloc final : jamais des postes
  t("Total", 392, 510),
  t("###########", 465, 510),
  t("TVA 6%", 392, 496),
  right("1 692,13 €", 519, 496),
  t("TVAC", 392, 482),
  t("###########", 465, 482),
  t("Signature du client:", LEFT, 450, BOLD),
  t("Pour Entreprise Exemple SRL:", 335, 450, BOLD),
  t("La signature vaut acceptation des conditions générales de vente", LEFT, 420),
].flat();

const grid = quoteGrid([page1, page2].flatMap((items, p) => pageLines(items, p)));
const col = (name) => QUOTE_HEADER.indexOf(name);
const rows = grid.slice(1);
const byLabel = (start) => rows.find((r) => r[col("Libellé")].startsWith(start));

test("tous les postes sont lus, et seulement eux", () => {
  assert.equal(grid[0], QUOTE_HEADER);
  assert.equal(rows.length, 8);
  assert.ok(!rows.some((r) => /total|tva|signature|exemple|chantier 142/i.test(r[col("Libellé")])));
});

test("un libellé aligné en bas est recollé avec les lignes au-dessus de celle des chiffres", () => {
  assert.ok(byLabel("Fourniture et pose cloison double metal stud + OSB 12mm + isolant 5cm (WC)"));
  assert.ok(byLabel("Fourniture et pose d'un plafond metal stud (ou lattage) hall"));
  assert.deepEqual(byLabel("Plafonnage nouveaux murs").slice(col("Unité")), ["m2", "230", "22,00 €", "5 064,40 €"]);
});

test("titres centrés = lots, sous-titres d'une autre police = sous-lots", () => {
  assert.deepEqual([...new Set(rows.map((r) => r[col("Lot")]))], ["Démolition", "Murs et cloisons", "Chauffage + Sanitaire – Chauffage", "Chauffage + Sanitaire – Sanitaire", "Peinture"]);
});

test("long descriptif : premier paragraphe en libellé, le reste en description", () => {
  const r = byLabel("Chaudière murale");
  assert.equal(r[col("Libellé")], "Chaudière murale à condensation");
  assert.equal(r[col("Description")], "Corps de chauffe et brûleur en inox\nInterface tactile et intuitive avec affichage des consommations\nRaccordement électrique complet et mise en service.");
  assert.deepEqual(r.slice(col("Unité")), ["pc", "1", "5 357,43 €", "5 357,43 €"]);
});

test("unité collée au libellé : elle retrouve sa colonne", () => {
  const r = byLabel("WC suspendu");
  assert.equal(r[col("Libellé")], "WC suspendu blanc avec abattant fourniture et pose");
  assert.equal(r[col("Unité")], "pc");
});

test("« Remise en peinture » est un poste, pas une ligne de remise", () => {
  assert.deepEqual(byLabel("Remise en peinture maison").slice(col("Unité")), ["m2", "430", "22,00 €", "9 460,00 €"]);
});

test("le total de ligne redonne la quantité ou le prix cachés par l'arrondi", () => {
  // 10 × 97,00 affiche 931,20 : la quantité est 9,6
  assert.deepEqual(reconcileTotal(10, 97, 931.2, 0, 2), { quantity: 9.6, unit_price: 97, ok: true });
  assert.deepEqual(reconcileTotal(230, 22, 5064.4, 0, 2), { quantity: 230.2, unit_price: 22, ok: true });
  // 9 × 576,65 affiche 5 189,82 : le prix a plus de deux décimales
  assert.deepEqual(reconcileTotal(9, 576.65, 5189.82, 0, 2), { quantity: 9, unit_price: 576.6467, ok: true });
  // Le total lui-même est arrondi : le prix exact est à un cran de la division
  const r = reconcileTotal(4, 890.6, 3562.42, 0, 2);
  assert.ok(r.ok && Math.round(r.unit_price * 100) / 100 === 890.6 && Math.round(4 * r.unit_price * 100) / 100 === 3562.42);
  // Rien à retrouver quand le compte est bon, ni quand une remise sépare le total du produit
  assert.deepEqual(reconcileTotal(12.5, 65, 812.5, 1, 2), { quantity: 12.5, unit_price: 65, ok: true });
  assert.deepEqual(reconcileTotal(10, 100, 900, 0, 2), { quantity: 10, unit_price: 100, ok: false });
  // Une colonne manque : elle se déduit du total
  assert.deepEqual(reconcileTotal(4, null, 100, 0, 2), { quantity: 4, unit_price: 25, ok: true });
});

test("le devis importé fait le total du document", () => {
  let sum = 0;
  for (const r of rows) {
    const [q, p, total] = r.slice(col("Quantité"));
    const fixed = reconcileTotal(cellNumber(q), cellNumber(p), cellNumber(total), decimalsOf(q), decimalsOf(p));
    assert.ok(fixed.ok, r[col("Libellé")]);
    sum += Math.round(fixed.quantity * fixed.unit_price * 100) / 100;
  }
  assert.equal(Math.round(sum * 100) / 100, Math.round((6000 + 931.2 + 812.5 + 5064.4 + 5357.43 + 5189.82 + 335.8 + 9460) * 100) / 100);
});

test("nombres et décimales affichées", () => {
  assert.equal(cellNumber("6 000,00 €"), 6000);
  assert.equal(cellNumber("1.250,50"), 1250.5);
  assert.equal(cellNumber("12,5"), 12.5);
  assert.equal(cellNumber("###########"), null);
  assert.equal(cellNumber("TVA 6%"), null);
  assert.equal(decimalsOf("12,5"), 1);
  assert.equal(decimalsOf("576,65 €"), 2);
  assert.equal(decimalsOf("230"), 0);
});

test("libellés au-dessous de la ligne des chiffres (cellule alignée en haut) : recollés aussi", () => {
  const items = [
    t("Qté", 360, 700, BOLD),
    t("P.U.", 420, 700, BOLD),
    t("Montant", 480, 700, BOLD),
    ...title(686, "Toiture"),
    ...item(672, "Fourniture et pose de tuiles en terre cuite", "m2", "45", "38,00 €", "1 710,00 €"),
    t("y compris lattage et contre-lattage", LEFT, 658),
    ...item(644, "Fenêtre de toit 114x118", "pc", "1", "1 850,00 €", "1 850,00 €"),
    ...item(630, "Gouttière en zinc", "mct", "3,5", "163,00 €", "570,50 €"),
    t("avec crochets et naissance", LEFT, 616),
    ...title(600, "Divers"),
    ...item(586, "Nettoyage de fin de chantier", "fft", "1", "350,00 €", "350,00 €"),
  ];
  const g = quoteGrid(pageLines(items, 0));
  assert.deepEqual(
    g.slice(1).map((r) => `${r[col("Lot")]}|${r[col("Libellé")]}`),
    ["Toiture|Fourniture et pose de tuiles en terre cuite y compris lattage et contre-lattage", "Toiture|Fenêtre de toit 114x118", "Toiture|Gouttière en zinc avec crochets et naissance", "Divers|Nettoyage de fin de chantier"],
  );
});

test("un document sans tableau de prix n'est pas pris pour un devis", () => {
  const letter = [t("Monsieur,", LEFT, 700), t("Nous vous remercions de votre demande du 12 mars.", LEFT, 686), t("Bien à vous,", LEFT, 672)];
  assert.equal(quoteGrid(pageLines(letter, 0)), null);
});

test("splitLabel : un texte court reste entier", () => {
  assert.deepEqual(splitLabel([{ text: "Mise en conformité + nouvelles prises et", x0: 53, x1: 231 }, { text: "interrupteurs", x0: 53, x1: 114 }], 276), { label: "Mise en conformité + nouvelles prises et interrupteurs", description: "" });
});
