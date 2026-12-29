// Essais du contrôle de ce que le modèle rend pour un brouillon de devis. Aucune dépendance :
//   node --test deploy/supabase/voice/devis.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { DRAFT_SCHEMA, REVISE_SCHEMA, cleanChanges, cleanDraft, cleanLines, draftBlock, draftMessage, libraryBlock, numbersIn, parseJson, shortlist } from "./devis.mjs";

const library = [
  { id: "a1", label: "Fourniture et pose de carrelage sol 60 × 60", unit: "m²", category: "Carrelage" },
  { id: "b2", label: "Peinture plafond deux couches", unit: "m²", category: "Peinture" },
  { id: "c3", label: "Receveur de douche extra-plat", unit: "pce", category: "Sanitaire" },
];
const list = shortlist("carrelage de la salle de bain", library);
const poste = (over) => ({ lot: "Carrelage", libelle: "Pose de carrelage", description: "", unite: "m2", quantite: 12, bibliotheque: null, prix_dit: null, prix_estime: null, suggestion: false, ...over });

test("une petite bibliothèque part entière, numérotée, sans prix", () => {
  assert.deepEqual(list.map((l) => [l.n, l.id]), [[1, "a1"], [2, "b2"], [3, "c3"]]);
  assert.ok(!("base_price" in list[0]));
  assert.equal(libraryBlock(list).split("\n")[0], "1 | Fourniture et pose de carrelage sol 60 × 60 | m² | Carrelage");
  assert.equal(libraryBlock([]), "(aucun poste)");
});

test("d'une grande bibliothèque, seuls partent les postes proches des notes", () => {
  const big = [...library, ...Array.from({ length: 400 }, (_, i) => ({ id: `x${i}`, label: `Tuyau de descente zinc ${i}`, unit: "m", category: "Toiture" }))];
  const kept = shortlist("on refait le carrelage et on repeint le plafond", big);
  assert.deepEqual(kept.map((l) => l.id), ["a1", "b2"]);
  assert.deepEqual(kept.map((l) => l.n), [1, 2]);
});

test("nombres dits dans les notes", () => {
  const known = numbersIn("Salle de bain de 2 m sur 3, faïence sur 1,20 m, deux fenêtres, budget 1 200 euros, 12.5 m²");
  for (const n of [2, 3, 1.2, 1200, 12.5]) assert.ok(known.has(n), String(n));
  assert.ok(!known.has(6));
});

test("poste de bibliothèque : seulement un numéro de la liste envoyée, et jamais d'estimation à côté", () => {
  const known = numbersIn("12 m² de carrelage");
  const [ok, unknown] = cleanLines([poste({ bibliotheque: 1, prix_estime: 85 }), poste({ libelle: "Autre", bibliotheque: 42, prix_estime: 85 })], list, known);
  assert.equal(ok.library_item_id, "a1");
  assert.equal(ok.estimated_price, null);
  assert.equal(ok.unit, "m²");
  assert.equal(unknown.library_item_id, null);
  assert.equal(unknown.estimated_price, 85);
});

test("un prix dit écarte l'estimation ; un prix nul ou négatif n'est pas un prix", () => {
  const known = numbersIn("12");
  const [said, zero] = cleanLines([poste({ prix_dit: 45, prix_estime: 60 }), poste({ libelle: "B", prix_estime: 0, prix_dit: -3 })], list, known);
  assert.equal(said.said_price, 45);
  assert.equal(said.estimated_price, null);
  assert.equal(zero.said_price, null);
  assert.equal(zero.estimated_price, null);
});

test("une quantité absente des notes est marquée à vérifier ; 1 va de soi ; une quantité nulle reste vide", () => {
  const known = numbersIn("pièce de 4 sur 5, remplacer la chaudière");
  const [calc, said, one, none] = cleanLines([poste({ quantite: 20 }), poste({ libelle: "B", quantite: 4 }), poste({ libelle: "C", quantite: 1, unite: "pc" }), poste({ libelle: "D", quantite: 0 })], list, known);
  assert.equal(calc.quantity_check, true);
  assert.equal(said.quantity_check, false);
  assert.equal(one.quantity_check, false);
  assert.equal(one.unit, "pce");
  assert.equal(none.quantity, null);
  assert.equal(none.quantity_check, false);
});

test("les suggestions sortent en dernier, plafonnées ; dans une correction, un ajout est une demande", () => {
  const known = new Set();
  const raw = [poste({ libelle: "Nettoyage", suggestion: true, quantite: null }), poste({ libelle: "Carrelage" }), ...Array.from({ length: 15 }, (_, i) => poste({ libelle: `S${i}`, suggestion: true, quantite: null }))];
  const lines = cleanLines(raw, list, known);
  assert.equal(lines[0].label, "Carrelage");
  assert.equal(lines.filter((l) => l.suggested).length, 10);
  const asked = cleanLines(raw.slice(0, 2), list, known, { allowSuggestions: false });
  assert.deepEqual(asked.map((l) => [l.label, l.suggested]), [["Nettoyage", false], ["Carrelage", false]]);
});

test("réponse abîmée : rien d'inventé", () => {
  assert.deepEqual(cleanLines(null, list, new Set()), []);
  assert.deepEqual(cleanLines([null, "x", { libelle: "  " }, { libelle: "Seul le libellé" }], list, new Set()).map((l) => [l.label, l.quantity, l.unit, l.library_item_id, l.estimated_price, l.suggested]), [["Seul le libellé", null, "", null, null, false]]);
  assert.deepEqual(parseJson('```json\n{"postes":[]}\n```'), { postes: [] });
  assert.deepEqual(parseJson('Voici : {"postes":[]} fin'), { postes: [] });
  assert.equal(parseJson("désolé"), null);
});

test("corrections : numéros valides seulement, champs inchangés absents", () => {
  const known = numbersIn("passe la faïence à 1,20 m");
  const changes = cleanChanges(
    [
      { ligne: 2, retirer: false, lot: null, libelle: null, description: "Hauteur 1,20 m", unite: null, quantite: 12, prix_dit: null },
      { ligne: 1, retirer: true, lot: null, libelle: null, description: null, unite: null, quantite: null, prix_dit: null },
      { ligne: 9, retirer: true, lot: null, libelle: null, description: null, unite: null, quantite: null, prix_dit: null },
      { ligne: 2, retirer: true, lot: null, libelle: null, description: null, unite: null, quantite: null, prix_dit: null },
      { ligne: 3, retirer: false, lot: null, libelle: null, description: null, unite: null, quantite: null, prix_dit: null },
    ],
    3,
    known,
  );
  assert.deepEqual(changes, [
    { line: 1, description: "Hauteur 1,20 m", quantity: 12, quantity_check: true },
    { line: 0, remove: true },
  ]);
});

test("brouillon envoyé pour correction : numéroté, sans prix", () => {
  const draft = cleanDraft([{ lot: "Carrelage", label: "Faïence murale", description: "", unit: "m²", quantity: 20, unit_price: 45 }, { lot: "", label: "Dépose", unit: "fft", quantity: null, removed: true }]);
  assert.equal(draftBlock(draft), "1 | Carrelage | Faïence murale | 20 m²\n2 | — | Dépose | — fft | déjà retirée");
  assert.ok(!JSON.stringify(draft).includes("45"));
});

test("message et schémas", () => {
  const message = draftMessage({ about: { chantier: "Maison" }, list, notes: "carrelage" });
  assert.ok(message.includes("1 | Fourniture et pose de carrelage sol 60 × 60") && message.includes("<<<\ncarrelage\n>>>"));
  // La sortie structurée demande que chaque propriété soit requise et qu'aucune autre ne soit admise.
  for (const schema of [DRAFT_SCHEMA, DRAFT_SCHEMA.properties.postes.items, REVISE_SCHEMA, REVISE_SCHEMA.properties.modifications.items]) {
    assert.deepEqual([...schema.required].sort(), Object.keys(schema.properties).sort());
    assert.equal(schema.additionalProperties, false);
  }
});
