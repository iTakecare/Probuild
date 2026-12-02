/**
 * Calculs du planning : fonctions pures, sans React ni accès aux données (essais : calc.check.ts).
 * Dates au format ISO « AAAA-MM-JJ ». Jours ouvrés = du lundi au vendredi (les jours fériés ne sont pas encore gérés).
 * Une dépendance est de type fin → début : la tâche commence au plus tôt le jour ouvré qui suit la fin de celle
 * dont elle dépend, plus un temps d'attente en jours ouvrés (séchage d'une chape…).
 */

export interface CalcTask {
  id: string;
  name?: string;
  start_date: string;
  end_date: string;
  duration_days: number;
  is_milestone?: boolean;
  /** start, reception, contractual_end, other */
  milestone_kind?: string | null;
  status?: "planned" | "in_progress" | "done" | "cancelled";
  assigned_partner_id?: string | null;
  project_id?: string;
}

export interface CalcDependency {
  task_id: string;
  depends_on_id: string;
  lag_days: number;
}

export interface Shift {
  task_id: string;
  name: string;
  old_start: string;
  old_end: string;
  new_start: string;
  new_end: string;
  partner_id: string | null;
}

// ----- Dates -----

const DAY = 86_400_000;
/** Jour civil en temps universel : aucun décalage d'heure d'été ne peut déplacer une date. */
export const parseIso = (iso: string): number => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
export const toIso = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
export const addDays = (iso: string, n: number): string => toIso(parseIso(iso) + n * DAY);
export const diffDays = (from: string, to: string): number => Math.round((parseIso(to) - parseIso(from)) / DAY);
export const isWorkday = (iso: string): boolean => {
  const d = new Date(parseIso(iso)).getUTCDay();
  return d !== 0 && d !== 6;
};
/** Le jour lui-même s'il est ouvré, sinon le premier jour ouvré qui suit. */
export const toWorkday = (iso: string): string => {
  let d = iso;
  while (!isWorkday(d)) d = addDays(d, 1);
  return d;
};
/** Le jour lui-même s'il est ouvré, sinon le dernier jour ouvré qui précède. */
export const toPreviousWorkday = (iso: string): string => {
  let d = iso;
  while (!isWorkday(d)) d = addDays(d, -1);
  return d;
};

/** Avance (ou recule) de n jours ouvrés à partir d'un jour ouvré. n = 0 rend le jour ouvré lui-même. */
export function addWorkdays(iso: string, n: number): string {
  let d = n >= 0 ? toWorkday(iso) : toPreviousWorkday(iso);
  let left = Math.abs(n);
  const step = n >= 0 ? 1 : -1;
  while (left > 0) {
    d = addDays(d, step);
    if (isWorkday(d)) left--;
  }
  return d;
}

/** Nombre de jours ouvrés d'une période, bornes comprises (0 si la fin précède le début). */
export function workdaysInclusive(start: string, end: string): number {
  if (parseIso(end) < parseIso(start)) return 0;
  const days = diffDays(start, end) + 1;
  const weeks = Math.floor(days / 7);
  let count = weeks * 5;
  let d = addDays(start, weeks * 7);
  for (let i = 0; i < days % 7; i++) {
    if (isWorkday(d)) count++;
    d = addDays(d, 1);
  }
  return count;
}

/** Écart signé en jours ouvrés entre deux dates : +2 si la seconde tombe deux jours ouvrés plus tard. */
export function workdayShift(from: string, to: string): number {
  if (from === to) return 0;
  return parseIso(to) > parseIso(from) ? workdaysInclusive(addDays(from, 1), to) : -workdaysInclusive(addDays(to, 1), from);
}

/** Date de fin d'une tâche de `duration` jours ouvrés qui commence à `start` (un jalon ou une durée ≤ 1 finit le jour même). */
export function endFromDuration(start: string, duration: number): string {
  const s = toWorkday(start);
  return duration <= 1 ? s : addWorkdays(s, duration - 1);
}

/** Durée en jours ouvrés d'une tâche (au moins 1). */
export const durationOf = (start: string, end: string): number => Math.max(1, workdaysInclusive(start, end));

// ----- Dépendances -----

/** Début au plus tôt d'une tâche d'après celles dont elle dépend, ou null si elle ne dépend de rien. */
export function earliestStart(taskId: string, tasks: Map<string, CalcTask>, deps: CalcDependency[]): string | null {
  let best: string | null = null;
  for (const d of deps) {
    if (d.task_id !== taskId) continue;
    const pred = tasks.get(d.depends_on_id);
    if (!pred || pred.status === "cancelled") continue;
    const candidate = addWorkdays(pred.end_date, 1 + Math.max(0, d.lag_days));
    if (!best || parseIso(candidate) > parseIso(best)) best = candidate;
  }
  return best;
}

/** Ajouter « task dépend de dependsOn » créerait-il une boucle ? */
export function wouldCreateCycle(deps: CalcDependency[], taskId: string, dependsOnId: string): boolean {
  if (taskId === dependsOnId) return true;
  // Boucle si dependsOn dépend déjà (directement ou non) de task.
  const seen = new Set<string>();
  const stack = [dependsOnId];
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === taskId) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    for (const d of deps) if (d.task_id === cur) stack.push(d.depends_on_id);
  }
  return false;
}

/** Tâches qui dépendent, directement ou non, de la tâche donnée. */
export function successorsOf(taskId: string, deps: CalcDependency[]): Set<string> {
  const out = new Set<string>();
  const stack = [taskId];
  while (stack.length) {
    const cur = stack.pop()!;
    for (const d of deps) {
      if (d.depends_on_id === cur && !out.has(d.task_id)) {
        out.add(d.task_id);
        stack.push(d.task_id);
      }
    }
  }
  return out;
}

/** Ordre de parcours où chaque tâche vient après celles dont elle dépend (les boucles éventuelles sont ignorées). */
export function topologicalOrder(tasks: CalcTask[], deps: CalcDependency[]): string[] {
  const ids = new Set(tasks.map((t) => t.id));
  const incoming = new Map<string, number>();
  for (const t of tasks) incoming.set(t.id, 0);
  for (const d of deps) if (ids.has(d.task_id) && ids.has(d.depends_on_id)) incoming.set(d.task_id, (incoming.get(d.task_id) ?? 0) + 1);
  const queue = tasks.filter((t) => (incoming.get(t.id) ?? 0) === 0).map((t) => t.id);
  const order: string[] = [];
  while (queue.length) {
    const cur = queue.shift()!;
    order.push(cur);
    for (const d of deps) {
      if (d.depends_on_id !== cur || !ids.has(d.task_id)) continue;
      const n = (incoming.get(d.task_id) ?? 0) - 1;
      incoming.set(d.task_id, n);
      if (n === 0) queue.push(d.task_id);
    }
  }
  return order;
}

export interface CascadeResult {
  /** Tâche déplacée (toujours en tête) puis tâches décalées par ricochet, dans l'ordre des dépendances */
  shifts: Shift[];
  old_project_end: string | null;
  new_project_end: string | null;
  /** La tâche déplacée commence avant la fin de ce dont elle dépend : le début demandé a été repoussé */
  constrained: boolean;
}

export const projectEnd = (tasks: Iterable<CalcTask>): string | null => {
  let end: string | null = null;
  for (const t of tasks) {
    // Le jalon « fin contractuelle » est un repère, pas une fin de travaux : il ne compte pas.
    if (t.status === "cancelled" || t.milestone_kind === "contractual_end") continue;
    if (!end || parseIso(t.end_date) > parseIso(end)) end = t.end_date;
  }
  return end;
};

/**
 * Déplace une tâche et décale en cascade celles qui en dépendent.
 * Règles : une tâche poussée garde sa durée en jours ouvrés ; une tâche n'est jamais avancée d'office (un retard se
 * propage, une avance libère de la marge sans rien déplacer) ; les tâches terminées ou annulées ne bougent pas.
 */
export function cascade(tasks: CalcTask[], deps: CalcDependency[], move: { task_id: string; start_date: string; end_date: string }): CascadeResult {
  const map = new Map(tasks.map((t) => [t.id, { ...t }]));
  const moved = map.get(move.task_id);
  if (!moved) return { shifts: [], old_project_end: projectEnd(tasks), new_project_end: projectEnd(tasks), constrained: false };
  const old_project_end = projectEnd(tasks);

  let start = toWorkday(move.start_date);
  let end = parseIso(move.end_date) < parseIso(start) ? start : toPreviousWorkday(move.end_date);
  if (parseIso(end) < parseIso(start)) end = start;
  const min = earliestStart(moved.id, map, deps);
  let constrained = false;
  if (min && parseIso(start) < parseIso(min)) {
    const duration = durationOf(start, end);
    start = min;
    end = endFromDuration(start, duration);
    constrained = true;
  }
  moved.start_date = start;
  moved.end_date = end;
  moved.duration_days = durationOf(start, end);

  const affected = successorsOf(moved.id, deps);
  for (const id of topologicalOrder(tasks, deps)) {
    if (!affected.has(id)) continue;
    const t = map.get(id);
    if (!t || t.status === "done" || t.status === "cancelled") continue;
    const earliest = earliestStart(id, map, deps);
    if (earliest && parseIso(t.start_date) < parseIso(earliest)) {
      const duration = t.is_milestone ? 1 : durationOf(t.start_date, t.end_date);
      t.start_date = earliest;
      t.end_date = endFromDuration(earliest, duration);
    }
  }

  const shifts: Shift[] = [];
  const push = (t: CalcTask) => {
    const before = tasks.find((x) => x.id === t.id)!;
    if (before.start_date === t.start_date && before.end_date === t.end_date) return;
    shifts.push({ task_id: t.id, name: before.name ?? "", old_start: before.start_date, old_end: before.end_date, new_start: t.start_date, new_end: t.end_date, partner_id: before.assigned_partner_id ?? null });
  };
  push(moved);
  for (const id of topologicalOrder(tasks, deps)) if (id !== moved.id && affected.has(id)) push(map.get(id)!);
  return { shifts, old_project_end, new_project_end: projectEnd(map.values()), constrained };
}

/**
 * Qui peut valider un glissement (§ 2.7 du cahier des charges) : un agent automatique seulement si le décalage ne
 * dépasse pas le seuil (2 jours ouvrés par défaut) et ne change pas la date de fin du chantier ; sinon une personne.
 */
export function agentMayValidate(c: { shifts: Shift[]; old_project_end: string | null; new_project_end: string | null }, maxWorkdays = 2): boolean {
  if (c.old_project_end !== c.new_project_end) return false;
  return c.shifts.every((s) => Math.abs(workdayShift(s.old_end, s.new_end)) <= maxWorkdays && Math.abs(workdayShift(s.old_start, s.new_start)) <= maxWorkdays);
}

/** Plus grand décalage (en jours ouvrés, signé) parmi les tâches touchées : sert à l'affichage. */
export function maxShift(shifts: Shift[]): number {
  let best = 0;
  for (const s of shifts) {
    const d = workdayShift(s.old_end, s.new_end);
    if (Math.abs(d) > Math.abs(best)) best = d;
  }
  return best;
}

// ----- Retards -----

export type Lateness = "none" | "late_start" | "late_end";

/** Une tâche est en retard si elle devait être finie et ne l'est pas, ou si elle devait avoir commencé et reste « prévue ». */
export function latenessOf(t: CalcTask, today: string): Lateness {
  if (t.status === "done" || t.status === "cancelled") return "none";
  if (parseIso(t.end_date) < parseIso(today)) return "late_end";
  if (t.status !== "in_progress" && !t.is_milestone && parseIso(t.start_date) < parseIso(today)) return "late_start";
  return "none";
}

/** Tâches en retard et tâches en aval qu'elles menacent (le « chemin en retard » mis en évidence dans le Gantt). */
export function latePath(tasks: CalcTask[], deps: CalcDependency[], today: string): { late: Set<string>; threatened: Set<string> } {
  const late = new Set(tasks.filter((t) => latenessOf(t, today) !== "none").map((t) => t.id));
  const threatened = new Set<string>();
  const open = new Map(tasks.map((t) => [t.id, t]));
  for (const id of late) {
    for (const s of successorsOf(id, deps)) {
      const t = open.get(s);
      if (t && t.status !== "done" && t.status !== "cancelled" && !late.has(s)) threatened.add(s);
    }
  }
  return { late, threatened };
}

/** Retard du chantier en jours ouvrés par rapport à une date de fin de référence (contractuelle ou prévue) ; 0 si à l'heure. */
export function projectDelay(tasks: CalcTask[], referenceEnd: string | null): number {
  const end = projectEnd(tasks);
  if (!end || !referenceEnd) return 0;
  return Math.max(0, workdayShift(referenceEnd, end));
}

// ----- Charge des sous-traitants -----

export interface Overlap {
  partner_id: string;
  a: string;
  b: string;
  from: string;
  to: string;
}

/** Un même sous-traitant prévu à deux endroits en même temps (deux chantiers différents). */
export function partnerOverlaps(tasks: CalcTask[]): Overlap[] {
  const byPartner = new Map<string, CalcTask[]>();
  for (const t of tasks) {
    if (!t.assigned_partner_id || t.status === "done" || t.status === "cancelled" || t.is_milestone) continue;
    byPartner.set(t.assigned_partner_id, [...(byPartner.get(t.assigned_partner_id) ?? []), t]);
  }
  const out: Overlap[] = [];
  for (const [partner_id, list] of byPartner) {
    const sorted = list.slice().sort((x, y) => parseIso(x.start_date) - parseIso(y.start_date));
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        if (parseIso(sorted[j].start_date) > parseIso(sorted[i].end_date)) break;
        if (sorted[i].project_id === sorted[j].project_id) continue;
        const from = sorted[j].start_date;
        const to = parseIso(sorted[i].end_date) < parseIso(sorted[j].end_date) ? sorted[i].end_date : sorted[j].end_date;
        out.push({ partner_id, a: sorted[i].id, b: sorted[j].id, from, to });
      }
    }
  }
  return out;
}

/** Une tâche tombe-t-elle sur une période d'indisponibilité déclarée par son sous-traitant ? */
export function hitsUnavailability(t: CalcTask, periods: { partner_id: string; date_from: string; date_to: string }[]): boolean {
  if (!t.assigned_partner_id) return false;
  return periods.some((p) => p.partner_id === t.assigned_partner_id && parseIso(p.date_from) <= parseIso(t.end_date) && parseIso(p.date_to) >= parseIso(t.start_date));
}

// ----- Confirmation de venue -----

/** Date limite de confirmation : n jours calendrier avant le début (J-7, J-2…). */
export const confirmationDue = (start: string, delayDays: number): string => addDays(start, -Math.max(0, delayDays));

/** La confirmation d'une tâche manque-t-elle à l'échéance ? */
export function confirmationMissing(t: { start_date: string; status?: string; confirmation_status: string; confirmation_due: string | null; assigned_partner_id?: string | null }, today: string): boolean {
  if (!t.assigned_partner_id || t.status === "done" || t.status === "cancelled") return false;
  if (t.confirmation_status === "confirmed") return false;
  if (t.confirmation_status === "refused") return true;
  return !!t.confirmation_due && parseIso(t.confirmation_due) <= parseIso(today);
}

// ----- Modèles -----

export interface TemplateTask {
  name: string;
  duration_days: number;
  /** Positions (dans le modèle) des tâches dont celle-ci dépend */
  depends_on: number[];
  lag_days: number;
  phase?: string;
  trade_key?: string;
  is_milestone?: boolean;
}

/** Dates d'un modèle posé à partir d'une date de début : chaque tâche au plus tôt, après celles dont elle dépend. */
export function scheduleTemplate(template: TemplateTask[], start: string): { start_date: string; end_date: string; duration_days: number }[] {
  const out: { start_date: string; end_date: string; duration_days: number }[] = [];
  const first = toWorkday(start);
  template.forEach((t, i) => {
    let s = first;
    for (const dep of t.depends_on) {
      if (dep < 0 || dep >= i || !out[dep]) continue;
      const candidate = addWorkdays(out[dep].end_date, 1 + Math.max(0, t.lag_days));
      if (parseIso(candidate) > parseIso(s)) s = candidate;
    }
    const duration = t.is_milestone ? 1 : Math.max(1, t.duration_days);
    out.push({ start_date: s, end_date: endFromDuration(s, duration), duration_days: duration });
  });
  return out;
}
