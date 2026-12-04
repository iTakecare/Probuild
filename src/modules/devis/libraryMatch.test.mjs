// Essais des rapprochements de la bibliothèque. Aucune dépendance : node --test src/modules/devis/libraryMatch.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { categoryOf, duplicateIds, libraryCategories, matchTrade, planLibraryImport, plainKey } from "./libraryMatch.ts";

const lib = [
  { id: "1", code: "", label: "Fourniture et pose de plinthes", unit: "mct", category: "Carrelage", base_price: 27 },
  { id: "2", code: "", label: "Fourniture et pose de plinthes", unit: "mct", category: "Menuiserie", base_price: 25 },
  { id: "3", code: "C-12", label: "Démolition cloison légère", unit: "m²", category: "Installation, démolition, évacuation et déblayage", base_price: 75 },
];
const row = (label, unit, base_price, category = "", code = "") => ({ code, label, unit, category, base_price, spec_description: "" });

test("clé : accents, majuscules, ponctuation et espaces ne comptent pas", () => {
  assert.equal(plainKey("  Fourniture & pose  CLOISON (5cm) "), "fourniture pose cloison 5cm");
  assert.equal(plainKey("m²"), plainKey("M2"));
});

test("import : un poste déjà présent n'est pas ajouté, le même libellé dans une autre catégorie reste un autre poste", () => {
  const plan = planLibraryImport(
    [
      row("fourniture et pose de plinthes", "MCT", 27, "carrelage"),
      row("Fourniture et pose de plinthes", "mct", 25, "Menuiserie"),
      row("Fourniture et pose de plinthes", "mct", 30, "Peinture"),
      row("Pose carrelage sol", "m2", 55, "Carrelage"),
    ],
    lib,
  );
  assert.equal(plan.known, 2);
  assert.deepEqual(plan.fresh.map((r) => `${r.label}|${r.category}`), ["Fourniture et pose de plinthes|Peinture", "Pose carrelage sol|Carrelage"]);
  assert.deepEqual(plan.priceChanges, []);
});

test("import : même code = même poste ; prix différent signalé, jamais appliqué d'office", () => {
  const plan = planLibraryImport([row("Démolition d'une cloison", "m2", 80, "Démolition", "c-12")], lib);
  assert.equal(plan.fresh.length, 0);
  assert.deepEqual(plan.priceChanges, [{ id: "3", label: "Démolition cloison légère", unit: "m²", from: 75, to: 80 }]);
});

test("import : ligne répétée dans le fichier comptée une fois ; sans catégorie, libellé et unité suffisent", () => {
  const plan = planLibraryImport([row("Velux 114x118", "pc", 1850, "Toiture"), row("velux 114X118", "pc", 1850, "toiture"), row("Démolition cloison légère", "m²", 75)], lib);
  assert.equal(plan.fresh.length, 1);
  assert.equal(plan.repeated, 1);
  assert.equal(plan.known, 1);
});

test("doublons déjà dans la bibliothèque", () => {
  const twice = [...lib, { id: "4", code: "", label: "FOURNITURE ET POSE DE PLINTHES", unit: "mct", category: "carrelage", base_price: 28 }];
  assert.deepEqual([...duplicateIds(twice)].sort(), ["1", "4"]);
  assert.equal(duplicateIds(lib).size, 0);
});

test("catégories et métier d'un lot", () => {
  const cats = libraryCategories([...lib, { category: " Carrelage " }, { category: "" }, { category: "Ancien", active: false }]);
  assert.deepEqual(cats, ["Carrelage", "Installation, démolition, évacuation et déblayage", "Menuiserie"]);
  assert.equal(categoryOf("carrelage", cats), "Carrelage");
  assert.equal(categoryOf("Gros œuvre", cats), null);
  const trades = [
    { id: "a", key: "installation", label: "Installation de chantier" },
    { id: "b", key: "plafonnage", label: "Plafonnage" },
    { id: "c", key: "menuiserie", label: "Menuiserie intérieure" },
    { id: "d", key: "peinture", label: "Peinture et finitions" },
    { id: "e", key: "facade", label: "Façade" },
  ];
  assert.equal(matchTrade("Plafonnage et cloisons", trades)?.id, "b");
  assert.equal(matchTrade("Menuiserie", trades)?.id, "c");
  assert.equal(matchTrade("Peinture", trades)?.id, "d");
  assert.equal(matchTrade("Façade", trades)?.id, "e");
  assert.equal(matchTrade("Installation, démolition, évacuation et déblayage", trades)?.id, "a");
  assert.equal(matchTrade("Plateforme", trades), null);
});
