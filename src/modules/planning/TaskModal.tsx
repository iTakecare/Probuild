/** Fiche d'une tâche du planning : création, puis modification. Les dates d'une tâche existante passent par un glissement. */
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Trash2, X } from "lucide-react";
import type { Lot, Partner, ProjectMember } from "@/domain/types";
import { ErrorNote, Field, Modal } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { run } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { t } from "@/i18n";
import { useDeleteTask, useSavePhase, useSaveTask } from "./api";
import { addWorkdays, durationOf, endFromDuration, parseIso, toWorkday, wouldCreateCycle } from "./calc";
import type { Phase, ScheduleDependency, ScheduleTask, TaskStatus } from "./types";

const STATUSES: TaskStatus[] = ["planned", "in_progress", "done", "cancelled"];
const MILESTONE_KINDS = ["start", "reception", "contractual_end", "other"];
const NEW_PHASE = "__new";

export interface TaskSaved {
  task: ScheduleTask;
  dependencies: { depends_on_id: string; lag_days: number }[];
  /** Dates demandées dans la fiche (pour une tâche existante, elles ne sont pas encore appliquées) */
  start: string;
  end: string;
  created: boolean;
}

export function TaskModal({
  open,
  onClose,
  projectId,
  task,
  defaultStart,
  tasks,
  deps,
  phases,
  lots,
  partners,
  members,
  canEdit,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  task: ScheduleTask | null;
  defaultStart: string;
  tasks: ScheduleTask[];
  deps: ScheduleDependency[];
  phases: Phase[];
  lots: Lot[];
  partners: Partner[];
  members: ProjectMember[];
  canEdit: boolean;
  onSaved: (saved: TaskSaved) => void;
}) {
  const save = useSaveTask(projectId);
  const savePhase = useSavePhase(projectId);
  const remove = useDeleteTask(projectId);

  const [name, setName] = useState("");
  const [lotId, setLotId] = useState("");
  const [phaseId, setPhaseId] = useState("");
  const [newPhase, setNewPhase] = useState("");
  const [start, setStart] = useState(defaultStart);
  const [duration, setDuration] = useState(1);
  const [partnerId, setPartnerId] = useState("");
  const [milestone, setMilestone] = useState(false);
  const [milestoneKind, setMilestoneKind] = useState("other");
  const [status, setStatus] = useState<TaskStatus>("planned");
  const [progress, setProgress] = useState(0);
  const [checklist, setChecklist] = useState(false);
  const [preds, setPreds] = useState<{ depends_on_id: string; lag_days: number }[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(task?.name ?? "");
    setLotId(task?.lot_id ?? "");
    setPhaseId(task?.phase_id ?? "");
    setNewPhase("");
    setStart(task?.start_date ?? toWorkday(defaultStart));
    setDuration(task ? (task.is_milestone ? 1 : durationOf(task.start_date, task.end_date)) : 1);
    setPartnerId(task?.assigned_partner_id ?? "");
    setMilestone(task?.is_milestone ?? false);
    setMilestoneKind(task?.milestone_kind ?? "other");
    setStatus(task?.status ?? "planned");
    setProgress(Number(task?.progress_pct ?? 0));
    setChecklist(task?.checklist_required ?? false);
    setPreds(task ? deps.filter((d) => d.task_id === task.id).map((d) => ({ depends_on_id: d.depends_on_id, lag_days: d.lag_days })) : []);
    setConfirmDelete(false);
    save.reset();
    remove.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, task?.id]);

  const byId = useMemo(() => new Map(tasks.map((x) => [x.id, x])), [tasks]);
  const selfId = task?.id ?? "__self";
  const otherDeps = useMemo(() => deps.filter((d) => d.task_id !== selfId), [deps, selfId]);
  /** Tâches qu'on peut encore choisir : pas elle-même, pas déjà choisie, et sans créer de boucle. */
  const candidates = useMemo(
    () => tasks.filter((x) => x.id !== selfId && x.status !== "cancelled" && !preds.some((p) => p.depends_on_id === x.id) && !wouldCreateCycle(otherDeps, selfId, x.id)),
    [tasks, selfId, preds, otherDeps],
  );

  const safeStart = start ? toWorkday(start) : toWorkday(defaultStart);
  const end = milestone ? safeStart : endFromDuration(safeStart, Math.max(1, duration));
  /** Début au plus tôt d'après les tâches choisies */
  const earliest = useMemo(() => {
    let best: string | null = null;
    for (const p of preds) {
      const pred = byId.get(p.depends_on_id);
      if (!pred) continue;
      const candidate = addWorkdays(pred.end_date, 1 + Math.max(0, p.lag_days));
      if (!best || parseIso(candidate) > parseIso(best)) best = candidate;
    }
    return best;
  }, [preds, byId]);
  const tooEarly = !!earliest && parseIso(safeStart) < parseIso(earliest);
  const datesChanged = !!task && (safeStart !== task.start_date || end !== task.end_date);

  /** § 7.5 : une tâche à check-list obligatoire ne démarre pas sans check-list complète ou dérogation (la base le refuse aussi). */
  const runsQ = useQuery({
    queryKey: ["checklist_runs", projectId, "task", task?.id],
    enabled: open && !!task?.id && task.checklist_required,
    queryFn: () => run<{ status: string }[]>(supabase.from("checklist_runs").select("status").eq("task_id", task!.id)),
  });
  const blocked = !!task && task.checklist_required && checklist && task.status === "planned" && (status === "in_progress" || status === "done") && !(runsQ.data ?? []).some((r) => r.status === "complete" || r.status === "waived");

  const subcontractors = partners.filter((p) => p.status !== "archived" && (p.kind === "subcontractor" || p.kind === "supplier" || p.id === partnerId));
  const busy = save.isPending || savePhase.isPending || remove.isPending;

  const submit = async () => {
    if (!name.trim() || !canEdit || blocked) return;
    let phase: string | null = phaseId || null;
    if (phaseId === NEW_PHASE) {
      if (!newPhase.trim()) phase = null;
      else phase = (await savePhase.mutateAsync({ name: newPhase.trim(), position: phases.length })).id;
    }
    // À la création, la tâche est posée au plus tôt permis par ce dont elle dépend.
    const s = !task && tooEarly ? earliest! : safeStart;
    const e = milestone ? s : endFromDuration(s, Math.max(1, duration));
    const member = partnerId ? (members.find((m) => m.partner_id === partnerId && m.status !== "removed") ?? null) : null;
    const saved = await save.mutateAsync({
      task: {
        id: task?.id,
        project_id: projectId,
        name: name.trim(),
        lot_id: lotId || null,
        phase_id: phase,
        start_date: s,
        end_date: e,
        assigned_partner_id: partnerId || null,
        assigned_member_id: member?.id ?? null,
        is_milestone: milestone,
        milestone_kind: milestone ? milestoneKind : null,
        status,
        progress_pct: status === "done" ? 100 : Math.max(0, Math.min(100, progress)),
        checklist_required: checklist,
        ...(task ? {} : { position: tasks.length }),
      },
      dependencies: preds,
    });
    onSaved({ task: saved, dependencies: preds, start: s, end: e, created: !task });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title={task ? t("planning.task.edit") : t("planning.task.new")}
      footer={
        <>
          {task && canEdit && (
            <button type="button" className="btn-ghost mr-auto text-bad" onClick={() => (confirmDelete ? remove.mutate(task.id, { onSuccess: onClose }) : setConfirmDelete(true))} disabled={busy}>
              <Trash2 className="h-4 w-4" />
              {confirmDelete ? t("planning.task.confirmDelete") : t("common.delete")}
            </button>
          )}
          <button type="button" className="btn-outline" onClick={onClose}>
            {canEdit ? t("common.cancel") : t("common.close")}
          </button>
          {canEdit && (
            <button type="button" className="btn-primary" onClick={submit} disabled={busy || !name.trim() || blocked}>
              {datesChanged ? t("planning.task.saveAndShift") : t("common.save")}
            </button>
          )}
        </>
      }
    >
      <fieldset disabled={!canEdit} className="grid gap-4 sm:grid-cols-2">
        <Field label={t("planning.task.name")} className="sm:col-span-2">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus={!task} />
        </Field>
        <Field label={t("planning.task.lot")}>
          <select className="input" value={lotId} onChange={(e) => setLotId(e.target.value)}>
            <option value="">{t("planning.task.noLot")}</option>
            {lots.map((l) => (
              <option key={l.id} value={l.id}>
                {[l.code, l.name].filter(Boolean).join(" · ")}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("planning.task.phase")} hint={t("planning.task.phaseHint")}>
          <select className="input" value={phaseId} onChange={(e) => setPhaseId(e.target.value)}>
            <option value="">{t("common.none")}</option>
            {phases.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
            <option value={NEW_PHASE}>{t("planning.task.newPhase")}</option>
          </select>
          {phaseId === NEW_PHASE && <input className="input mt-2" value={newPhase} onChange={(e) => setNewPhase(e.target.value)} placeholder={t("planning.task.newPhaseName")} />}
        </Field>

        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" checked={milestone} onChange={(e) => setMilestone(e.target.checked)} />
          {t("planning.task.milestone")}
        </label>
        {milestone && (
          <Field label={t("planning.task.milestoneKind")} className="sm:col-span-2">
            <select className="input" value={milestoneKind} onChange={(e) => setMilestoneKind(e.target.value)}>
              {MILESTONE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {t(`planning.milestone.${k}`)}
                </option>
              ))}
            </select>
          </Field>
        )}

        <Field label={milestone ? t("common.date") : t("planning.task.start")} hint={tooEarly ? t("planning.task.tooEarly", { date: fmtDate(earliest) }) : undefined}>
          <input type="date" className="input" value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        {!milestone && (
          <Field label={t("planning.task.duration")} hint={t("planning.task.endsOn", { date: fmtDate(end) })}>
            <input type="number" min={1} max={400} className="input num" value={duration} onChange={(e) => setDuration(Math.max(1, Math.round(Number(e.target.value) || 1)))} />
          </Field>
        )}
        {datesChanged && <p className="rounded-lg bg-warn/10 px-3 py-2 text-xs text-warn sm:col-span-2">{t("planning.task.datesNote")}</p>}

        <Field label={t("planning.task.partner")}>
          <select className="input" value={partnerId} onChange={(e) => setPartnerId(e.target.value)}>
            <option value="">{t("planning.task.ownTeam")}</option>
            {subcontractors.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("common.status")}>
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`planning.status.${s}`)}
              </option>
            ))}
          </select>
        </Field>
        {!milestone && (
          <Field label={t("planning.task.progress")}>
            <input type="number" min={0} max={100} step={5} className="input num" value={status === "done" ? 100 : progress} disabled={status === "done"} onChange={(e) => setProgress(Number(e.target.value) || 0)} />
          </Field>
        )}
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" checked={checklist} onChange={(e) => setChecklist(e.target.checked)} />
          {t("planning.task.checklistRequired")}
        </label>

        <div className="sm:col-span-2">
          <div className="mb-1.5 text-xs font-medium text-muted">{t("planning.task.dependsOn")}</div>
          {preds.length === 0 && <p className="text-sm text-faint">{t("planning.task.noDependency")}</p>}
          <ul className="space-y-2">
            {preds.map((p) => {
              const pred = byId.get(p.depends_on_id);
              return (
                <li key={p.depends_on_id} className="flex flex-wrap items-center gap-2 rounded-lg border border-line/70 px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">
                    {pred?.name ?? "—"} <span className="text-faint">· {t("planning.task.endsOn", { date: fmtDate(pred?.end_date) })}</span>
                  </span>
                  <label className="flex items-center gap-1.5 text-xs text-muted">
                    {t("planning.task.lag")}
                    <input
                      type="number"
                      min={0}
                      max={90}
                      className="input num h-8 w-16 px-2"
                      value={p.lag_days}
                      onChange={(e) => setPreds(preds.map((x) => (x.depends_on_id === p.depends_on_id ? { ...x, lag_days: Math.max(0, Math.round(Number(e.target.value) || 0)) } : x)))}
                    />
                  </label>
                  <button type="button" className="btn-ghost h-8 w-8 px-0" onClick={() => setPreds(preds.filter((x) => x.depends_on_id !== p.depends_on_id))} aria-label={t("common.remove")}>
                    <X className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
          </ul>
          {candidates.length > 0 && (
            <select
              className="input mt-2"
              value=""
              onChange={(e) => {
                if (e.target.value) setPreds([...preds, { depends_on_id: e.target.value, lag_days: 0 }]);
              }}
            >
              <option value="">{t("planning.task.addDependency")}</option>
              {candidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          <p className="mt-1 text-xs text-faint">{t("planning.task.dependencyHint")}</p>
        </div>
      </fieldset>
      {blocked && <p className="mt-4 rounded-lg bg-warn/10 px-3 py-2 text-sm text-warn">{t("planning.task.checklistBlocked")}</p>}
      {(save.error || savePhase.error || remove.error) && (
        <div className="mt-4">
          <ErrorNote error={save.error ?? savePhase.error ?? remove.error} />
        </div>
      )}
    </Modal>
  );
}
