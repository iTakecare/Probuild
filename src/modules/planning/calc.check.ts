/**
 * Essais des calculs du planning. Sans dépendance : `node --test src/modules/planning/calc.check.ts`
 * (Node 22.18 ou plus récent lit le TypeScript directement).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addWorkdays,
  agentMayValidate,
  cascade,
  confirmationDue,
  confirmationMissing,
  durationOf,
  endFromDuration,
  hitsUnavailability,
  isWorkday,
  latePath,
  latenessOf,
  maxShift,
  partnerOverlaps,
  projectDelay,
  projectEnd,
  scheduleTemplate,
  toWorkday,
  workdayShift,
  workdaysInclusive,
  wouldCreateCycle,
  type CalcDependency,
  type CalcTask,
} from "./calc.ts";

// Repères : le 2026-12-07 est un lundi, le 2026-12-11 un vendredi, le 2026-12-12 un samedi.
test("jours ouvrés : week-end exclu", () => {
  assert.equal(isWorkday("2026-12-07"), true);
  assert.equal(isWorkday("2026-12-12"), false);
  assert.equal(isWorkday("2026-12-13"), false);
  assert.equal(toWorkday("2026-12-12"), "2026-12-14");
  assert.equal(workdaysInclusive("2026-12-07", "2026-12-11"), 5);
  assert.equal(workdaysInclusive("2026-12-07", "2026-12-18"), 10);
  assert.equal(workdaysInclusive("2026-12-11", "2026-12-14"), 2);
  assert.equal(workdaysInclusive("2026-12-12", "2026-12-13"), 0);
  assert.equal(workdaysInclusive("2026-12-11", "2026-12-07"), 0);
});

test("ajout de jours ouvrés : passe le week-end, dans les deux sens", () => {
  assert.equal(addWorkdays("2026-12-07", 0), "2026-12-07");
  assert.equal(addWorkdays("2026-12-07", 4), "2026-12-11");
  assert.equal(addWorkdays("2026-12-11", 1), "2026-12-14");
  assert.equal(addWorkdays("2026-12-11", 6), "2026-12-21");
  assert.equal(addWorkdays("2026-12-14", -1), "2026-12-11");
  assert.equal(addWorkdays("2026-12-12", 1), "2026-12-15"); // samedi → lundi, puis un jour ouvré
});

test("durée et date de fin", () => {
  assert.equal(endFromDuration("2026-12-07", 5), "2026-12-11");
  assert.equal(endFromDuration("2026-12-10", 3), "2026-12-14");
  assert.equal(endFromDuration("2026-12-12", 1), "2026-12-14");
  assert.equal(durationOf("2026-12-10", "2026-12-14"), 3);
  assert.equal(durationOf("2026-12-07", "2026-12-07"), 1);
});

test("écart signé en jours ouvrés", () => {
  assert.equal(workdayShift("2026-12-11", "2026-12-11"), 0);
  assert.equal(workdayShift("2026-12-11", "2026-12-14"), 1);
  assert.equal(workdayShift("2026-12-11", "2026-12-15"), 2);
  assert.equal(workdayShift("2026-12-15", "2026-12-11"), -2);
  assert.equal(workdayShift("2026-12-07", "2026-12-21"), 10);
});

// Chantier type : démolition → électricité et sanitaire → plafonnage (après les deux) → peinture ; chape avec séchage.
const T = (id: string, start: string, end: string, extra: Partial<CalcTask> = {}): CalcTask => ({ id, name: id, start_date: start, end_date: end, duration_days: durationOf(start, end), status: "planned", ...extra });
const tasks: CalcTask[] = [
  T("demol", "2026-12-07", "2026-12-09"),
  T("elec", "2026-12-10", "2026-12-16", { assigned_partner_id: "dubois", project_id: "p1" }),
  T("sani", "2026-12-10", "2026-12-14", { assigned_partner_id: "sanitherm", project_id: "p1" }),
  T("plaf", "2026-12-17", "2026-12-23", { assigned_partner_id: "rossi", project_id: "p1" }),
  T("peint", "2026-12-24", "2026-12-30"),
  T("fin", "2026-12-31", "2026-12-31", { is_milestone: true }),
];
const deps: CalcDependency[] = [
  { task_id: "elec", depends_on_id: "demol", lag_days: 0 },
  { task_id: "sani", depends_on_id: "demol", lag_days: 0 },
  { task_id: "plaf", depends_on_id: "elec", lag_days: 0 },
  { task_id: "plaf", depends_on_id: "sani", lag_days: 0 },
  { task_id: "peint", depends_on_id: "plaf", lag_days: 0 },
  { task_id: "fin", depends_on_id: "peint", lag_days: 0 },
];

test("cascade : un retard de l'électricien pousse le plafonnage, la peinture et la fin", () => {
  // L'électricité finit 3 jours ouvrés plus tard (mer. 16 → lun. 21).
  const r = cascade(tasks, deps, { task_id: "elec", start_date: "2026-12-10", end_date: "2026-12-21" });
  const by = Object.fromEntries(r.shifts.map((s) => [s.task_id, s]));
  assert.deepEqual(r.shifts.map((s) => s.task_id), ["elec", "plaf", "peint", "fin"]);
  assert.equal(by.plaf.new_start, "2026-12-22");
  assert.equal(by.plaf.new_end, "2026-12-28"); // 5 jours ouvrés gardés
  assert.equal(by.peint.new_start, "2026-12-29");
  assert.equal(by.peint.new_end, "2027-01-04");
  assert.equal(by.fin.new_start, "2027-01-05");
  assert.equal(by.sani, undefined); // le sanitaire ne dépend pas de l'électricité
  assert.equal(r.old_project_end, "2026-12-31");
  assert.equal(r.new_project_end, "2027-01-05");
  assert.equal(maxShift(r.shifts), 3);
  assert.equal(by.plaf.partner_id, "rossi");
});

test("cascade : un retard absorbé par la marge ne déplace rien d'autre", () => {
  // Le sanitaire finit 2 jours plus tard (lun. 14 → mer. 16) : le plafonnage attendait déjà l'électricité jusqu'au 16.
  const r = cascade(tasks, deps, { task_id: "sani", start_date: "2026-12-10", end_date: "2026-12-16" });
  assert.deepEqual(r.shifts.map((s) => s.task_id), ["sani"]);
  assert.equal(r.new_project_end, r.old_project_end);
});

test("cascade : une avance ne tire pas les tâches suivantes", () => {
  const r = cascade(tasks, deps, { task_id: "elec", start_date: "2026-12-10", end_date: "2026-12-14" });
  assert.deepEqual(r.shifts.map((s) => s.task_id), ["elec"]);
});

test("cascade : un début demandé avant la fin de ce dont la tâche dépend est repoussé", () => {
  const r = cascade(tasks, deps, { task_id: "plaf", start_date: "2026-12-14", end_date: "2026-12-18" });
  assert.equal(r.constrained, true);
  assert.equal(r.shifts.length, 0); // ramenée à ses dates d'origine : au plus tôt le 17
});

test("cascade : temps d'attente en jours ouvrés (séchage)", () => {
  const t2 = [T("chape", "2026-12-07", "2026-12-08"), T("carrelage", "2026-12-09", "2026-12-11")];
  const d2: CalcDependency[] = [{ task_id: "carrelage", depends_on_id: "chape", lag_days: 5 }];
  const r = cascade(t2, d2, { task_id: "chape", start_date: "2026-12-07", end_date: "2026-12-08" });
  assert.equal(r.shifts.length, 1);
  assert.equal(r.shifts[0].task_id, "carrelage");
  assert.equal(r.shifts[0].new_start, "2026-12-16"); // 8 + 1 + 5 jours ouvrés
  assert.equal(r.shifts[0].new_end, "2026-12-18");
});

test("cascade : les tâches terminées ne bougent pas", () => {
  const done = tasks.map((t) => (t.id === "plaf" ? { ...t, status: "done" as const } : t));
  const r = cascade(done, deps, { task_id: "elec", start_date: "2026-12-10", end_date: "2026-12-21" });
  assert.deepEqual(r.shifts.map((s) => s.task_id), ["elec"]);
});

test("boucle de dépendances refusée", () => {
  assert.equal(wouldCreateCycle(deps, "demol", "peint"), true);
  assert.equal(wouldCreateCycle(deps, "peint", "demol"), false);
  assert.equal(wouldCreateCycle(deps, "elec", "elec"), true);
  assert.equal(wouldCreateCycle(deps, "sani", "elec"), false);
});

test("validation : l'agent ne valide que 2 jours ouvrés au plus, sans toucher à la date de fin", () => {
  const big = cascade(tasks, deps, { task_id: "elec", start_date: "2026-12-10", end_date: "2026-12-21" });
  assert.equal(agentMayValidate(big), false);
  const small = cascade(tasks, deps, { task_id: "sani", start_date: "2026-12-10", end_date: "2026-12-16" });
  assert.equal(maxShift(small.shifts), 2);
  assert.equal(agentMayValidate(small), true);
  assert.equal(agentMayValidate(small, 1), false);
  // Un seul jour, mais la date de fin du chantier bouge : validation humaine.
  const end = cascade(tasks, deps, { task_id: "peint", start_date: "2026-12-24", end_date: "2026-12-31" });
  assert.equal(maxShift(end.shifts), 1);
  assert.equal(agentMayValidate(end), false);
});

test("retards : tâche non finie à l'échéance, tâche non commencée, chemin menacé", () => {
  const today = "2026-12-15";
  assert.equal(latenessOf(tasks[0], today), "late_end"); // démolition non clôturée
  assert.equal(latenessOf({ ...tasks[0], status: "done" }, today), "none");
  assert.equal(latenessOf(tasks[1], today), "late_start"); // électricité prévue le 10, toujours « prévue »
  assert.equal(latenessOf({ ...tasks[1], status: "in_progress" }, today), "none");
  assert.equal(latenessOf(tasks[3], today), "none");
  const state = tasks.map((t) => (t.id === "demol" ? { ...t, status: "done" as const } : t.id === "sani" ? { ...t, status: "in_progress" as const } : t));
  const p = latePath(state, deps, today);
  assert.deepEqual([...p.late].sort(), ["elec", "sani"]);
  assert.deepEqual([...p.threatened].sort(), ["fin", "peint", "plaf"]);
  assert.equal(projectDelay(tasks, "2026-12-29"), 2);
  assert.equal(projectDelay(tasks, "2026-12-31"), 0);
  assert.equal(projectDelay(tasks, null), 0);
});

test("charge : un sous-traitant prévu sur deux chantiers en même temps", () => {
  const multi = [...tasks, T("autre", "2026-12-15", "2026-12-18", { assigned_partner_id: "dubois", project_id: "p2" }), T("meme", "2026-12-11", "2026-12-12", { assigned_partner_id: "dubois", project_id: "p1" })];
  const o = partnerOverlaps(multi);
  assert.equal(o.length, 1);
  assert.equal(o[0].partner_id, "dubois");
  assert.equal(o[0].from, "2026-12-15");
  assert.equal(o[0].to, "2026-12-16");
  assert.equal(hitsUnavailability(tasks[1], [{ partner_id: "dubois", date_from: "2026-12-16", date_to: "2026-12-20" }]), true);
  assert.equal(hitsUnavailability(tasks[1], [{ partner_id: "dubois", date_from: "2026-12-17", date_to: "2026-12-20" }]), false);
  assert.equal(hitsUnavailability(tasks[1], [{ partner_id: "rossi", date_from: "2026-12-10", date_to: "2026-12-20" }]), false);
});

test("confirmation de venue : échéance J-n et confirmation manquante", () => {
  assert.equal(confirmationDue("2026-12-17", 7), "2026-12-10");
  const base = { start_date: "2026-12-17", assigned_partner_id: "rossi", confirmation_due: "2026-12-10" };
  assert.equal(confirmationMissing({ ...base, confirmation_status: "pending" }, "2026-12-09"), false);
  assert.equal(confirmationMissing({ ...base, confirmation_status: "pending" }, "2026-12-10"), true);
  assert.equal(confirmationMissing({ ...base, confirmation_status: "confirmed" }, "2026-12-15"), false);
  assert.equal(confirmationMissing({ ...base, confirmation_status: "refused" }, "2026-12-01"), true);
  assert.equal(confirmationMissing({ ...base, assigned_partner_id: null, confirmation_status: "pending" }, "2026-12-15"), false);
});

test("modèle de planning : dates posées à partir d'un début", () => {
  const dates = scheduleTemplate(
    [
      { name: "Démolition", duration_days: 3, depends_on: [], lag_days: 0 },
      { name: "Électricité", duration_days: 5, depends_on: [0], lag_days: 0 },
      { name: "Chape", duration_days: 2, depends_on: [0], lag_days: 0 },
      { name: "Carrelage", duration_days: 4, depends_on: [1, 2], lag_days: 5 },
      { name: "Réception", duration_days: 0, depends_on: [3], lag_days: 0, is_milestone: true },
    ],
    "2026-12-05", // un samedi : le chantier commence le lundi 7
  );
  assert.deepEqual(dates[0], { start_date: "2026-12-07", end_date: "2026-12-09", duration_days: 3 });
  assert.deepEqual(dates[1], { start_date: "2026-12-10", end_date: "2026-12-16", duration_days: 5 });
  assert.deepEqual(dates[2], { start_date: "2026-12-10", end_date: "2026-12-11", duration_days: 2 });
  assert.equal(dates[3].start_date, "2026-12-24"); // après l'électricité (16) + 1 + 5 jours ouvrés
  assert.equal(dates[4].start_date, dates[4].end_date);
});

test("fin du chantier : le jalon « fin contractuelle » est un repère et ne compte pas", () => {
  const list: CalcTask[] = [
    { id: "a", name: "Peinture", start_date: "2027-01-04", end_date: "2027-01-13", duration_days: 8 },
    { id: "r", name: "Réception provisoire", start_date: "2027-01-14", end_date: "2027-01-14", duration_days: 1, is_milestone: true, milestone_kind: "reception" },
    { id: "c", name: "Fin contractuelle", start_date: "2027-02-15", end_date: "2027-02-15", duration_days: 1, is_milestone: true, milestone_kind: "contractual_end" },
  ];
  const links: CalcDependency[] = [{ task_id: "r", depends_on_id: "a", lag_days: 0 }];
  assert.equal(projectEnd(list), "2027-01-14");
  assert.equal(projectDelay(list, "2027-02-15"), 0);
  // Un mois de retard sur la peinture : la fin prévue dépasse la date contractuelle, et cela se voit.
  const r = cascade(list, links, { task_id: "a", start_date: "2027-02-08", end_date: "2027-02-17" });
  assert.equal(r.old_project_end, "2027-01-14");
  assert.equal(r.new_project_end, "2027-02-18");
  assert.equal(agentMayValidate(r), false);
});
