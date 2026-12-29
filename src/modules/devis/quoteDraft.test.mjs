// Essais du brouillon de devis rédigé depuis des notes de visite, côté aperçu. Aucune dépendance :
//   node --test src/modules/devis/quoteDraft.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { applyDraft, draftPayload, draftRows, editRow, keepEstimate, linkLibrary, priceCounts, priceOrigin, rowFlags, rowIssues } from "./quoteDraft.ts";

const LIB = new Set(["lib-carrelage", "lib-peinture"]);
const ctx = {
  inLibrary: (id) => LIB.has(id),
  // Rapprochement par le libellé, réduit ici à un cas : « peinture » est dans la bibliothèque.
  match: (row) => (/peinture/i.test(row.label) ? { id: "lib-peinture" } : null),
};
const line = (over) => ({ lot: "Carrelage", label: "Pose de carrelage", description: "", unit: "m2", quantity: 12, library_item_id: null, said_price: null, estimated_price: null, suggested: false, ...over });

const rows = draftRows(
  [
    line({ library_item_id: "lib-carrelage", estimated_price: 99 }),
    line({ lot: "Sanitaire", label: "Receveur de douche 90 × 120", unit: "pce", quantity: 1, estimated_price: 480 }),
    line({ lot: "Démolition", label: "Dépose de la baignoire", unit: "fft", quantity: null }),
    line({ lot: "Divers", label: "Nettoyage de fin de chantier", unit: "fft", quantity: null, estimated_price: 250, suggested: true }),
    line({ lot: "Peinture", label: "Peinture du plafond", quantity: 6, quantity_check: true }),
    line({ lot: "Carrelage", label: "Faïence murale", quantity: 20, said_price: 45, estimated_price: 60, library_item_id: "inconnu" }),
  ],
  ctx,
);
const by = (start) => rows.find((r) => r.label.startsWith(start));

test("un poste de bibliothèque prend le prix de la bibliothèque, jamais celui de l'assistant", () => {
  const r = by("Pose de carrelage");
  assert.equal(r.library_item_id, "lib-carrelage");
  assert.equal(r.unit_price, null);
  assert.equal(r.price_source, undefined);
  assert.equal(priceOrigin(r, ctx.inLibrary), "library");
  assert.equal(r.unit, "m²");
});

test("sans poste de bibliothèque, le prix de l'assistant est une estimation à vérifier", () => {
  const r = by("Receveur");
  assert.equal(r.unit_price, 480);
  assert.equal(r.price_source, "estimate");
  assert.equal(priceOrigin(r, ctx.inLibrary), "estimate");
  assert.deepEqual(rowFlags(r), ["estimate"]);
});

test("ni bibliothèque ni estimation : à chiffrer ; quantité non dite : vide et signalée", () => {
  const r = by("Dépose");
  assert.equal(r.unit_price, null);
  assert.equal(r.quantity, null);
  assert.equal(priceOrigin(r, ctx.inLibrary), "none");
  assert.deepEqual(r.issues, ["quantity"]);
});

test("un poste suggéré arrive en dernier, décoché", () => {
  const r = rows[rows.length - 1];
  assert.equal(r.label, "Nettoyage de fin de chantier");
  assert.equal(r.suggested, true);
  assert.equal(r.skip, true);
  assert.ok(rows.slice(0, -1).every((x) => !x.suggested && !x.skip));
});

test("un poste que l'assistant ne rattache pas est rapproché par son libellé ; une quantité calculée est signalée", () => {
  const r = by("Peinture du plafond");
  assert.equal(r.library_item_id, "lib-peinture");
  assert.deepEqual(r.issues, ["calc"]);
});

test("un prix dit dans les notes passe avant tout ; un poste de bibliothèque inconnu est ignoré", () => {
  const r = by("Faïence");
  assert.equal(r.unit_price, 45);
  assert.equal(r.price_source, "said");
  assert.equal(r.library_item_id, null);
  assert.equal(priceOrigin(r, ctx.inLibrary), "own");
});

test("compteur des origines de prix sur les lignes reprises", () => {
  assert.deepEqual(priceCounts(rows.filter((r) => !r.skip), ctx.inLibrary), { library: 2, estimate: 1, none: 1, own: 1 });
});

test("retenir une estimation, ou choisir un poste de bibliothèque, lève le signalement", () => {
  const kept = keepEstimate(by("Receveur"));
  assert.equal(kept.price_source, "manual");
  assert.equal(kept.unit_price, 480);
  assert.deepEqual(rowFlags(kept), []);
  const linked = linkLibrary(by("Receveur"), "lib-carrelage");
  assert.equal(linked.unit_price, null);
  assert.equal(linked.price_source, undefined);
  // Un prix lu dans un fichier n'est pas effacé par le choix d'un poste de bibliothèque.
  const fromFile = linkLibrary({ ...by("Faïence"), price_source: undefined }, "lib-carrelage");
  assert.equal(fromFile.unit_price, 45);
});

test("correction à la main : prix saisi, quantité saisie", () => {
  const r = editRow(by("Receveur"), { label: "Receveur de douche extra-plat", description: "", lot: "Sanitaire", unit: "pce", quantity: 2, unit_price: 520 });
  assert.equal(r.label, "Receveur de douche extra-plat");
  assert.equal(r.unit_price, 520);
  assert.equal(r.price_source, "manual");
  assert.equal(r.quantity, 2);
  // Prix inchangé : l'estimation reste une estimation.
  const same = editRow(by("Receveur"), { label: "Receveur", description: "", lot: "Sanitaire", unit: "pce", quantity: 1, unit_price: 480 });
  assert.equal(same.price_source, "estimate");
  // Quantité saisie : plus « calculée », plus « manquante ».
  const q = editRow(by("Dépose"), { label: "Dépose de la baignoire", description: "", lot: "Démolition", unit: "fft", quantity: 1, unit_price: null });
  assert.deepEqual(q.issues, []);
  assert.deepEqual(editRow(by("Peinture du plafond"), { label: "Peinture du plafond", description: "", lot: "Peinture", unit: "m²", quantity: 7, unit_price: null }).issues, []);
});

test("correction demandée en une phrase : seules les lignes visées changent", () => {
  const faience = rows.findIndex((r) => r.label.startsWith("Faïence"));
  const depose = rows.findIndex((r) => r.label.startsWith("Dépose"));
  const next = applyDraft(
    rows,
    {
      changes: [
        { line: faience, quantity: 12, quantity_check: true, description: "Hauteur 1,20 m" },
        { line: depose, remove: true },
        { line: 99, label: "hors brouillon" },
      ],
      lines: [line({ lot: "Peinture", label: "Peinture des murs", quantity: null, estimated_price: 18 }), line({ lot: "Électricité", label: "Remplacement du spot", unit: "pce", quantity: 1 })],
    },
    ctx,
  );
  // Rien n'a bougé dans le brouillon d'origine
  assert.equal(rows[faience].quantity, 20);
  const f = next.find((r) => r.label.startsWith("Faïence"));
  assert.equal(f.quantity, 12);
  assert.equal(f.description, "Hauteur 1,20 m");
  assert.equal(f.unit_price, 45);
  assert.deepEqual(f.issues, ["calc"]);
  // Une ligne retirée reste visible, décochée
  assert.equal(next.find((r) => r.label.startsWith("Dépose")).skip, true);
  // Les ajouts se rangent à la fin de leur lot, sinon avant les suggestions
  const labels = next.map((r) => r.label);
  assert.equal(labels.indexOf("Peinture des murs"), labels.indexOf("Peinture du plafond") + 1);
  assert.equal(labels.indexOf("Remplacement du spot"), labels.length - 2);
  assert.equal(labels[labels.length - 1], "Nettoyage de fin de chantier");
  // « Peinture des murs » est rapproché de la bibliothèque : son estimation est écartée
  assert.equal(next.find((r) => r.label === "Peinture des murs").unit_price, null);
  // Les lignes non visées sont intactes
  assert.deepEqual(next.find((r) => r.label.startsWith("Receveur")), by("Receveur"));
});

test("ce qui part au service pour une correction ne porte aucun prix", () => {
  const payload = draftPayload(rows);
  assert.equal(payload.length, rows.length);
  assert.deepEqual(Object.keys(payload[0]).sort(), ["description", "label", "lot", "quantity", "removed", "unit"]);
  assert.equal(payload[payload.length - 1].removed, false);
});

test("contrôles d'une ligne", () => {
  assert.deepEqual(rowIssues({ quantity: null, unit: "" }), ["quantity", "unit"]);
  assert.deepEqual(rowIssues({ quantity: 3, unit: "palette" }), ["oddUnit"]);
  assert.deepEqual(rowIssues({ quantity: 3, unit: "m²" }), []);
});
