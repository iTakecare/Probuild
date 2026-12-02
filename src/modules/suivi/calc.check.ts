/** Essais des calculs du suivi. Sans dépendance : `node --test src/modules/suivi/calc.check.ts`. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { billableItems, checklistState, finalReceptionDue, hoursBetween, lineAmount, overallProgress, reserveOverdue, statementTotals } from "./calc.ts";

const items = [
  { id: "t", parent_id: null, kind: "text", quantity: 0, unit_price: 0, progress_pct: 0 },
  { id: "a", parent_id: null, kind: "item", quantity: 10, unit_price: 100, progress_pct: 50 }, // 1 000 €
  { id: "b", parent_id: null, kind: "item", quantity: 1, unit_price: 3000, progress_pct: 0 }, // détaillé en sous-postes
  { id: "b1", parent_id: "b", kind: "item", quantity: 2, unit_price: 500, progress_pct: 100 }, // 1 000 €
  { id: "b2", parent_id: "b", kind: "item", quantity: 4, unit_price: 500, progress_pct: 0 }, // 2 000 €
  { id: "o", parent_id: null, kind: "option", quantity: 1, unit_price: 900, progress_pct: 0 },
];

test("postes à avancement : les feuilles seulement, ni titres ni options ni postes détaillés", () => {
  assert.deepEqual(billableItems(items).map((i) => i.id), ["a", "b1", "b2"]);
});

test("montant d'une ligne : écart de cumul fois le total du poste", () => {
  assert.equal(lineAmount({ item_id: "a", previous_pct: 50, declared_pct: 80, validated_pct: null }, items[1]), 300);
  // Le chef de chantier ramène 80 % à 70 % : c'est le validé qui compte.
  assert.equal(lineAmount({ item_id: "a", previous_pct: 50, declared_pct: 80, validated_pct: 70 }, items[1]), 200);
  // Avancement revu à la baisse : montant négatif.
  assert.equal(lineAmount({ item_id: "a", previous_pct: 50, declared_pct: 40, validated_pct: null }, items[1]), -100);
  assert.equal(lineAmount({ item_id: "x", previous_pct: 0, declared_pct: 100, validated_pct: null }, undefined), 0);
});

test("totaux d'un état : période, cumul et base", () => {
  const map = new Map(items.map((i) => [i.id, i]));
  const totals = statementTotals(
    [
      { item_id: "a", previous_pct: 50, declared_pct: 80, validated_pct: null },
      { item_id: "b2", previous_pct: 0, declared_pct: 25, validated_pct: null },
    ],
    map,
  );
  assert.deepEqual(totals, { period: 800, cumulative: 1300, base: 3000 });
});

test("arrondi au centime sur des quantités à décimales", () => {
  const item = { quantity: 12.345, unit_price: 17.89 }; // 220,85 €
  assert.equal(lineAmount({ item_id: "z", previous_pct: 0, declared_pct: 33.33, validated_pct: null }, item), 73.61);
});

test("avancement global pondéré par les montants", () => {
  // a : 50 % de 1 000 ; b1 : 100 % de 1 000 ; b2 : 0 % de 2 000 → 1 500 / 4 000
  assert.equal(overallProgress(items), 37.5);
  assert.equal(overallProgress([]), 0);
});

test("présences : heures entre l'arrivée et le départ", () => {
  assert.equal(hoursBetween("2026-12-01T07:30:00Z", "2026-12-01T16:00:00Z"), 8.5);
  assert.equal(hoursBetween("2026-12-01T07:30:00Z", null), 0);
  assert.equal(hoursBetween("2026-12-01T16:00:00Z", "2026-12-01T07:30:00Z"), 0);
});

test("check-list : complète quand tout est coché et que les photos obligatoires sont jointes", () => {
  assert.equal(checklistState([]).complete, false);
  const s = checklistState([
    { done: true, photo_required: true, document_id: null },
    { done: true, photo_required: false },
  ]);
  assert.deepEqual(s, { done: 2, total: 2, missingPhotos: 1, complete: false });
  assert.equal(checklistState([{ done: true, photo_required: true, document_id: "d" }]).complete, true);
});

test("réception définitive : un an après la provisoire", () => {
  assert.equal(finalReceptionDue("2027-01-14"), "2028-01-14");
  assert.equal(finalReceptionDue("2026-11-30", 3), "2027-02-28");
  assert.equal(finalReceptionDue("2026-10-15", 6), "2027-04-15");
});

test("réserve en retard : échéance passée et pas encore corrigée", () => {
  assert.equal(reserveOverdue({ status: "assigned", due_date: "2026-12-01" }, "2026-12-02"), true);
  assert.equal(reserveOverdue({ status: "fixed", due_date: "2026-12-01" }, "2026-12-02"), false);
  assert.equal(reserveOverdue({ status: "open", due_date: null }, "2026-12-02"), false);
  assert.equal(reserveOverdue({ status: "open", due_date: "2026-12-02" }, "2026-12-02"), false);
});
