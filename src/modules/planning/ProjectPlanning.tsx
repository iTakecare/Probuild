/** Onglet « Planning » d'un chantier : Gantt, confirmations de venue, glissements et leur journal. */
import { useMemo, useState } from "react";
import { AlertTriangle, CalendarPlus, Check, LayoutTemplate, Plus, Save, Send, X } from "lucide-react";
import type { ProjectTabProps } from "@/modules/types";
import { useLots, usePartners, useProjectMembers, useTrades } from "@/app/api";
import { useCurrentOrg, useOrg } from "@/app/org";
import { Badge, Card, EmptyState, ErrorNote, Field, Modal, Spinner, Stat, TabBar, tabClass, type Tone } from "@/components/ui";
import { fmtDate, fmtDateTime, todayIso } from "@/lib/format";
import { t } from "@/i18n";
import {
  useApplyTemplate,
  useDecideChange,
  useDependencies,
  usePhases,
  useRequestAllConfirmations,
  useSaveTemplate,
  useScheduleChanges,
  useScheduleTasks,
  useSetConfirmation,
  useTemplates,
  useUnavailabilities,
} from "./api";
import { cascade, confirmationMissing, earliestStart, hitsUnavailability, latePath, parseIso, projectDelay, projectEnd, topologicalOrder, type CascadeResult, type TemplateTask } from "./calc";
import { Gantt, Legend, makeScale, type GanttBar, type GanttRow } from "./Gantt";
import { ShiftDialog, ShiftRows } from "./ShiftDialog";
import { TaskModal, type TaskSaved } from "./TaskModal";
import type { ChangeStatus, ConfirmationStatus, ScheduleChange, ScheduleTask } from "./types";

type View = "gantt" | "confirmations" | "changes";
const ZOOMS = { day: 30, week: 16, month: 7 } as const;
type Zoom = keyof typeof ZOOMS;

const CONFIRM_TONE: Record<ConfirmationStatus, Tone> = { none: "neutral", pending: "warn", confirmed: "ok", refused: "bad" };
const CHANGE_TONE: Record<ChangeStatus, Tone> = { proposed: "warn", validated: "ok", adjusted: "ok", refused: "bad", cancelled: "neutral" };

export function ProjectPlanning({ project }: ProjectTabProps) {
  const org = useCurrentOrg();
  const { canEdit, profile } = useOrg();
  const today = todayIso();
  const tasksQ = useScheduleTasks(project.id);
  const depsQ = useDependencies(project.id);
  const phasesQ = usePhases(project.id);
  const changesQ = useScheduleChanges(project.id);
  const lotsQ = useLots(project.id);
  const partnersQ = usePartners(org.id);
  const membersQ = useProjectMembers(project.id);
  const unavailableQ = useUnavailabilities(org.id);

  const [view, setView] = useState<View>("gantt");
  const [zoom, setZoom] = useState<Zoom>("week");
  const [groupBy, setGroupBy] = useState<"lot" | "phase">("lot");
  const [editing, setEditing] = useState<{ task: ScheduleTask | null } | null>(null);
  const [shift, setShift] = useState<{ task: ScheduleTask; result: CascadeResult } | null>(null);
  const [templateOpen, setTemplateOpen] = useState<"apply" | "save" | null>(null);

  const tasks = useMemo(() => tasksQ.data ?? [], [tasksQ.data]);
  const deps = useMemo(() => depsQ.data ?? [], [depsQ.data]);
  const phases = phasesQ.data ?? [];
  const lots = lotsQ.data ?? [];
  const partners = partnersQ.data ?? [];
  const changes = changesQ.data ?? [];
  const agentThreshold = Number(org.settings?.agent_max_shift_days ?? 2) || 2;
  const userName = profile?.full_name || profile?.email || "";
  const partnerName = (id: string | null) => partners.find((p) => p.id === id)?.name ?? "";

  const { late, threatened } = useMemo(() => latePath(tasks, deps, today), [tasks, deps, today]);
  const live = tasks.filter((x) => x.status !== "cancelled");
  const end = projectEnd(tasks);
  const delay = projectDelay(tasks, project.contractual_end_date);
  const missing = live.filter((x) => confirmationMissing(x, today));
  const pending = changes.filter((c) => c.status === "proposed");
  const taskMap = useMemo(() => new Map(tasks.map((x) => [x.id, x])), [tasks]);
  /** Tâches qui commencent avant la fin de ce dont elles dépendent */
  const broken = useMemo(
    () =>
      tasks.filter((x) => {
        if (x.status === "done" || x.status === "cancelled") return false;
        const min = earliestStart(x.id, taskMap, deps);
        return !!min && parseIso(x.start_date) < parseIso(min);
      }),
    [tasks, taskMap, deps],
  );
  const unavailable = live.filter((x) => x.status !== "done" && hitsUnavailability(x, unavailableQ.data ?? []));

  const scale = useMemo(
    () => makeScale([...tasks.flatMap((x) => [x.start_date, x.end_date]), project.start_date, project.contractual_end_date, today], ZOOMS[zoom], today),
    [tasks, project.start_date, project.contractual_end_date, zoom, today],
  );

  const { rows, bars } = useMemo(() => {
    const rows: GanttRow[] = [];
    const bars: GanttBar[] = [];
    const groups: { id: string; label: string; match: (x: ScheduleTask) => boolean }[] =
      groupBy === "lot"
        ? [...lots.map((l) => ({ id: l.id, label: [l.code, l.name].filter(Boolean).join(" · "), match: (x: ScheduleTask) => x.lot_id === l.id })), { id: "none", label: t("planning.gantt.noLot"), match: (x: ScheduleTask) => !x.lot_id || !lots.some((l) => l.id === x.lot_id) }]
        : [...phases.map((p) => ({ id: p.id, label: p.name, match: (x: ScheduleTask) => x.phase_id === p.id })), { id: "none", label: t("planning.gantt.noPhase"), match: (x: ScheduleTask) => !x.phase_id || !phases.some((p) => p.id === x.phase_id) }];
    for (const g of groups) {
      const list = tasks.filter(g.match).sort((a, b) => parseIso(a.start_date) - parseIso(b.start_date) || a.position - b.position);
      if (!list.length) continue;
      rows.push({ kind: "group", id: `g-${g.id}`, label: g.label });
      for (const x of list) {
        const partner = partners.find((p) => p.id === x.assigned_partner_id)?.name;
        rows.push({ kind: "task", id: x.id, label: x.name, sub: partner });
        const flag = x.status === "done" || x.status === "cancelled" || !x.assigned_partner_id ? undefined : confirmationMissing(x, today) ? "missing" : x.confirmation_status === "none" ? undefined : x.confirmation_status;
        bars.push({
          id: x.id,
          start: x.start_date,
          end: x.end_date,
          milestone: x.is_milestone,
          tone: x.status === "cancelled" ? "cancelled" : x.status === "done" ? "done" : late.has(x.id) ? "late" : x.status === "in_progress" ? "progress" : "planned",
          threatened: threatened.has(x.id),
          progress: Number(x.progress_pct),
          label: x.name,
          flag,
        });
      }
    }
    return { rows, bars };
  }, [tasks, lots, phases, partners, groupBy, late, threatened, today]);

  if (tasksQ.isLoading || depsQ.isLoading || lotsQ.isLoading || phasesQ.isLoading) return <Spinner label={t("common.loading")} />;
  const error = tasksQ.error ?? depsQ.error ?? lotsQ.error ?? phasesQ.error ?? changesQ.error;
  if (error) return <ErrorNote error={error} />;

  const openShift = (task: ScheduleTask, result: CascadeResult) => {
    if (result.shifts.length) setShift({ task, result });
  };
  const onMove = (id: string, start: string, endDate: string) => {
    const task = taskMap.get(id);
    if (task) openShift(task, cascade(tasks, deps, { task_id: id, start_date: start, end_date: endDate }));
  };
  const onSaved = (s: TaskSaved) => {
    setEditing(null);
    if (s.created) return;
    // Les dates ne sont pas encore changées : on calcule le glissement avec les dépendances qui viennent d'être enregistrées.
    const nextDeps = [...deps.filter((d) => d.task_id !== s.task.id), ...s.dependencies.map((d) => ({ ...d, task_id: s.task.id, org_id: s.task.org_id, project_id: s.task.project_id }))];
    const nextTasks = tasks.map((x) => (x.id === s.task.id ? s.task : x));
    openShift(s.task, cascade(nextTasks, nextDeps, { task_id: s.task.id, start_date: s.start, end_date: s.end }));
  };

  const markers = project.contractual_end_date ? [{ date: project.contractual_end_date, label: t("planning.gantt.contractualEnd", { date: fmtDate(project.contractual_end_date) }) }] : [];
  const alerts: { key: string; text: string; action?: () => void; actionLabel?: string }[] = [
    ...(delay > 0 ? [{ key: "delay", text: t("planning.alert.delay", { n: delay, date: fmtDate(project.contractual_end_date) }) }] : []),
    ...[...late].map((id) => ({ key: `late-${id}`, text: t("planning.alert.late", { name: taskMap.get(id)?.name ?? "", date: fmtDate(taskMap.get(id)?.end_date) }), action: () => setEditing({ task: taskMap.get(id) ?? null }), actionLabel: t("common.open") })),
    ...broken.map((x) => ({ key: `broken-${x.id}`, text: t("planning.alert.broken", { name: x.name }), action: canEdit ? () => onMove(x.id, x.start_date, x.end_date) : undefined, actionLabel: t("planning.alert.realign") })),
    ...unavailable.map((x) => ({ key: `unav-${x.id}`, text: t("planning.alert.unavailable", { name: x.name, partner: partnerName(x.assigned_partner_id) }) })),
  ];

  return (
    <div>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("planning.stat.end")} value={end ? fmtDate(end) : "—"} hint={project.contractual_end_date ? t("planning.stat.contractual", { date: fmtDate(project.contractual_end_date) }) : t("planning.stat.noContractual")} tone={delay > 0 ? "bad" : undefined} />
        <Stat label={t("planning.stat.late")} value={late.size} hint={t("planning.stat.threatened", { n: threatened.size })} tone={late.size ? "bad" : "ok"} />
        <Stat label={t("planning.stat.confirmations")} value={missing.length} hint={t("planning.stat.confirmDelay", { n: project.confirm_delay_days })} tone={missing.length ? "warn" : undefined} />
        <Stat label={t("planning.stat.pending")} value={pending.length} hint={t("planning.stat.pendingHint")} tone={pending.length ? "warn" : undefined} />
      </div>

      <TabBar>
        {(["gantt", "confirmations", "changes"] as View[]).map((v) => (
          <button key={v} type="button" className={tabClass(view === v)} onClick={() => setView(v)}>
            {t(`planning.view.${v}`)}
            {v === "changes" && pending.length > 0 && <Badge tone="warn" className="ml-1.5">{pending.length}</Badge>}
            {v === "confirmations" && missing.length > 0 && <Badge tone="warn" className="ml-1.5">{missing.length}</Badge>}
          </button>
        ))}
      </TabBar>

      {view === "gantt" && (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-line p-0.5">
              {(Object.keys(ZOOMS) as Zoom[]).map((z) => (
                <button key={z} type="button" onClick={() => setZoom(z)} className={`rounded-lg px-2.5 py-1 text-xs font-medium ${zoom === z ? "bg-fg text-bg" : "text-muted"}`}>
                  {t(`planning.zoom.${z}`)}
                </button>
              ))}
            </div>
            <div className="inline-flex rounded-xl border border-line p-0.5">
              {(["lot", "phase"] as const).map((g) => (
                <button key={g} type="button" onClick={() => setGroupBy(g)} className={`rounded-lg px-2.5 py-1 text-xs font-medium ${groupBy === g ? "bg-fg text-bg" : "text-muted"}`}>
                  {t(`planning.group.${g}`)}
                </button>
              ))}
            </div>
            <div className="ml-auto flex flex-wrap gap-2">
              {canEdit && tasks.length > 0 && (
                <button type="button" className="btn-outline" onClick={() => setTemplateOpen("save")}>
                  <Save className="h-4 w-4" />
                  <span className="hidden sm:inline">{t("planning.template.saveAs")}</span>
                </button>
              )}
              {canEdit && (
                <button type="button" className="btn-primary" onClick={() => setEditing({ task: null })}>
                  <Plus className="h-4 w-4" />
                  {t("planning.task.new")}
                </button>
              )}
            </div>
          </div>

          {alerts.length > 0 && (
            <div className="mb-3 space-y-1.5">
              {alerts.slice(0, 6).map((a) => (
                <div key={a.key} className="flex items-start gap-2 rounded-lg bg-warn/10 px-3 py-2 text-sm text-warn">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span className="min-w-0 flex-1">{a.text}</span>
                  {a.action && (
                    <button type="button" className="shrink-0 text-xs font-semibold underline" onClick={a.action}>
                      {a.actionLabel}
                    </button>
                  )}
                </div>
              ))}
              {alerts.length > 6 && <p className="px-1 text-xs text-muted">{t("planning.alert.more", { n: alerts.length - 6 })}</p>}
            </div>
          )}

          <Gantt
            rows={rows}
            bars={bars}
            links={deps.map((d) => ({ from: d.depends_on_id, to: d.task_id }))}
            scale={scale}
            today={today}
            markers={markers}
            canEdit={canEdit}
            onOpen={(id) => setEditing({ task: taskMap.get(id) ?? null })}
            onMove={onMove}
            empty={
              <EmptyState
                icon={<CalendarPlus className="h-8 w-8" />}
                title={t("planning.empty.title")}
                body={t("planning.empty.body")}
                action={
                  canEdit && (
                    <div className="flex flex-wrap justify-center gap-2">
                      <button type="button" className="btn-primary" onClick={() => setEditing({ task: null })}>
                        <Plus className="h-4 w-4" />
                        {t("planning.task.new")}
                      </button>
                      <button type="button" className="btn-outline" onClick={() => setTemplateOpen("apply")}>
                        <LayoutTemplate className="h-4 w-4" />
                        {t("planning.template.apply")}
                      </button>
                    </div>
                  )
                }
              />
            }
          />
          {rows.length > 0 && <Legend />}
          {rows.length > 0 && canEdit && <p className="mt-2 text-xs text-faint">{t("planning.gantt.hint")}</p>}
        </>
      )}

      {view === "confirmations" && <Confirmations projectId={project.id} tasks={live} delayDays={project.confirm_delay_days} today={today} canEdit={canEdit} partnerName={partnerName} userName={userName} />}

      {view === "changes" && <Changes projectId={project.id} changes={changes} taskMap={taskMap} canEdit={canEdit} partnerName={partnerName} agentThreshold={agentThreshold} loading={changesQ.isLoading} />}

      <TaskModal
        open={!!editing}
        onClose={() => setEditing(null)}
        projectId={project.id}
        task={editing?.task ?? null}
        defaultStart={end && parseIso(end) > parseIso(today) ? end : (project.start_date && parseIso(project.start_date) > parseIso(today) ? project.start_date : today)}
        tasks={tasks}
        deps={deps}
        phases={phases}
        lots={lots}
        partners={partners}
        members={membersQ.data ?? []}
        canEdit={canEdit}
        onSaved={onSaved}
      />
      <ShiftDialog
        open={!!shift}
        onClose={() => setShift(null)}
        projectId={project.id}
        task={shift?.task ?? null}
        result={shift?.result ?? null}
        contractualEnd={project.contractual_end_date}
        agentThreshold={agentThreshold}
        requestedByName={userName}
        partnerName={partnerName}
      />
      <Templates mode={templateOpen} onClose={() => setTemplateOpen(null)} project={project} tasks={tasks} />
    </div>
  );
}

// ----- Confirmations de venue (§ 6.2) -----
function Confirmations({ projectId, tasks, delayDays, today, canEdit, partnerName, userName }: { projectId: string; tasks: ScheduleTask[]; delayDays: number; today: string; canEdit: boolean; partnerName: (id: string | null) => string; userName: string }) {
  const set = useSetConfirmation(projectId);
  const askAll = useRequestAllConfirmations(projectId);
  const list = tasks.filter((x) => x.assigned_partner_id && x.status !== "done" && !x.is_milestone).sort((a, b) => parseIso(a.start_date) - parseIso(b.start_date));
  const toAsk = list.filter((x) => x.confirmation_status === "none" && x.status === "planned");
  if (!list.length) return <EmptyState title={t("planning.confirm.emptyTitle")} body={t("planning.confirm.emptyBody")} />;
  return (
    <Card
      padded={false}
      title={t("planning.confirm.title")}
      actions={
        canEdit && toAsk.length > 0 ? (
          <button type="button" className="btn-outline" disabled={askAll.isPending} onClick={() => askAll.mutate({ tasks: toAsk, delayDays })}>
            <Send className="h-4 w-4" />
            {t("planning.confirm.askAll", { n: toAsk.length })}
          </button>
        ) : undefined
      }
    >
      <p className="border-b border-line/60 px-5 py-3 text-xs text-muted">{t("planning.confirm.intro", { n: delayDays })}</p>
      {(set.error || askAll.error) && (
        <div className="p-4">
          <ErrorNote error={set.error ?? askAll.error} />
        </div>
      )}
      <ul className="divide-y divide-line/60">
        {list.map((x) => {
          const isMissing = confirmationMissing(x, today);
          return (
            <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
              <div className="min-w-0 flex-1 basis-56">
                <div className="truncate text-sm font-medium">{x.name}</div>
                <div className="text-xs text-muted">
                  {partnerName(x.assigned_partner_id)} · {t("planning.confirm.from", { date: fmtDate(x.start_date) })}
                </div>
                {x.confirmed_at && <div className="text-xs text-faint">{t("planning.confirm.answered", { name: x.confirmed_by_name || "—", date: fmtDateTime(x.confirmed_at) })}</div>}
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={isMissing && x.confirmation_status !== "refused" ? "bad" : CONFIRM_TONE[x.confirmation_status]}>{isMissing && x.confirmation_status === "pending" ? t("planning.confirm.overdue") : t(`planning.confirmation.${x.confirmation_status}`)}</Badge>
                {x.confirmation_due && x.confirmation_status === "pending" && <span className="num text-xs text-muted">{t("planning.confirm.due", { date: fmtDate(x.confirmation_due) })}</span>}
              </div>
              {canEdit && (
                <div className="flex gap-1.5">
                  {x.confirmation_status === "none" && (
                    <button type="button" className="btn-outline h-8 px-2.5 text-xs" disabled={set.isPending} onClick={() => set.mutate({ task: x, status: "pending", delayDays })}>
                      {t("planning.confirm.ask")}
                    </button>
                  )}
                  {x.confirmation_status !== "confirmed" && (
                    <button type="button" className="btn-outline h-8 px-2.5 text-xs" disabled={set.isPending} onClick={() => set.mutate({ task: x, status: "confirmed", delayDays, byName: t("planning.confirm.notedBy", { partner: partnerName(x.assigned_partner_id), user: userName }) })} title={t("planning.confirm.markConfirmed")}>
                      <Check className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">{t("planning.confirm.markConfirmed")}</span>
                    </button>
                  )}
                  {x.confirmation_status !== "refused" && x.confirmation_status !== "none" && (
                    <button type="button" className="btn-outline h-8 px-2.5 text-xs" disabled={set.isPending} onClick={() => set.mutate({ task: x, status: "refused", delayDays, byName: t("planning.confirm.notedBy", { partner: partnerName(x.assigned_partner_id), user: userName }) })} title={t("planning.confirm.markRefused")}>
                      <X className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">{t("planning.confirm.markRefused")}</span>
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

// ----- Journal des glissements -----
function Changes({ projectId, changes, taskMap, canEdit, partnerName, agentThreshold, loading }: { projectId: string; changes: ScheduleChange[]; taskMap: Map<string, ScheduleTask>; canEdit: boolean; partnerName: (id: string | null) => string; agentThreshold: number; loading: boolean }) {
  const decide = useDecideChange(projectId);
  const [open, setOpen] = useState<ScheduleChange | null>(null);
  const [note, setNote] = useState("");
  if (loading) return <Spinner label={t("common.loading")} />;
  if (!changes.length) return <EmptyState title={t("planning.changes.emptyTitle")} body={t("planning.changes.emptyBody")} />;

  const shiftsOf = (c: ScheduleChange) => [
    { task_id: c.task_id, name: taskMap.get(c.task_id)?.name ?? "", old_start: c.old_start ?? "", old_end: c.old_end ?? "", new_start: c.new_start ?? "", new_end: c.new_end ?? "", partner_id: taskMap.get(c.task_id)?.assigned_partner_id ?? null },
    ...(c.impact ?? []),
  ];
  /** Le planning a-t-il bougé depuis la proposition ? Dans ce cas l'impact calculé n'est plus juste. */
  const stale = (c: ScheduleChange) => {
    const task = taskMap.get(c.task_id);
    if (!task || task.start_date !== c.old_start || task.end_date !== c.old_end) return true;
    return (c.impact ?? []).some((s) => {
      const x = taskMap.get(s.task_id);
      return !x || x.start_date !== s.old_start || x.end_date !== s.old_end;
    });
  };
  const act = (decision: "validated" | "refused" | "cancelled") =>
    open &&
    decide.mutate(
      { id: open.id, decision, note: note.trim() },
      {
        onSuccess: () => {
          setOpen(null);
          setNote("");
        },
      },
    );

  return (
    <>
      <Card padded={false} title={t("planning.changes.title")}>
        <ul className="divide-y divide-line/60">
          {changes.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-left hover:bg-surface-2/50"
                onClick={() => {
                  decide.reset();
                  setNote("");
                  setOpen(c);
                }}
              >
                <div className="min-w-0 flex-1 basis-56">
                  <div className="truncate text-sm font-medium">
                    {taskMap.get(c.task_id)?.name ?? "—"} <span className="font-normal text-muted">· {t(`planning.kind.${c.kind}`)}</span>
                  </div>
                  <div className="truncate text-xs text-muted">{c.reason || t("planning.changes.noReason")}</div>
                  <div className="text-xs text-faint">
                    {fmtDateTime(c.created_at)}
                    {c.requested_by_name && ` · ${c.requested_by_name}`}
                  </div>
                </div>
                <div className="num text-xs text-muted">
                  {fmtDate(c.old_end)} → <span className="text-fg">{fmtDate(c.new_end)}</span>
                  {(c.impact?.length ?? 0) > 0 && <span className="ml-2">{t("planning.changes.impactCount", { n: c.impact.length })}</span>}
                </div>
                <div className="flex items-center gap-1.5">
                  {c.old_project_end !== c.new_project_end && <Badge tone="bad">{t("planning.changes.endMoved")}</Badge>}
                  {c.status !== "proposed" && c.decided_by_kind === "agent" && <Badge tone="info">{t("planning.changes.byAgent")}</Badge>}
                  <Badge tone={CHANGE_TONE[c.status]}>{t(`planning.changeStatus.${c.status}`)}</Badge>
                </div>
              </button>
            </li>
          ))}
        </ul>
      </Card>

      <Modal
        open={!!open}
        onClose={() => setOpen(null)}
        wide
        title={t("planning.changes.detail")}
        footer={
          open?.status === "proposed" && canEdit ? (
            <>
              <button type="button" className="btn-outline mr-auto" disabled={decide.isPending} onClick={() => act("refused")}>
                {t("planning.changes.refuse")}
              </button>
              <button type="button" className="btn-primary" disabled={decide.isPending || stale(open)} onClick={() => act("validated")}>
                {t("planning.changes.validate")}
              </button>
            </>
          ) : (
            <button type="button" className="btn-outline" onClick={() => setOpen(null)}>
              {t("common.close")}
            </button>
          )
        }
      >
        {open && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge tone={CHANGE_TONE[open.status]}>{t(`planning.changeStatus.${open.status}`)}</Badge>
              <span className="text-muted">{t(`planning.kind.${open.kind}`)}</span>
              <span className="text-faint">
                {fmtDateTime(open.created_at)}
                {open.requested_by_name && ` · ${open.requested_by_name}`}
              </span>
            </div>
            <p className="text-sm">{open.reason || t("planning.changes.noReason")}</p>
            <ShiftRows shifts={shiftsOf(open)} partnerName={partnerName} />
            <div className="text-sm">
              <span className="text-muted">{t("planning.shift.projectEnd")} </span>
              <span className="num font-medium">{open.old_project_end === open.new_project_end ? t("planning.shift.endUnchanged", { date: fmtDate(open.new_project_end) }) : `${fmtDate(open.old_project_end)} → ${fmtDate(open.new_project_end)}`}</span>
            </div>
            {open.status === "proposed" ? (
              <>
                {stale(open) && <p className="rounded-lg bg-bad/10 px-3 py-2 text-sm text-bad">{t("planning.changes.stale")}</p>}
                <p className="rounded-lg bg-surface-2 px-3 py-2 text-xs text-muted">{t("planning.changes.rule", { n: agentThreshold })}</p>
                {canEdit && (
                  <Field label={t("planning.changes.note")}>
                    <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
                  </Field>
                )}
              </>
            ) : (
              <p className="text-xs text-muted">
                {t("planning.changes.decided", { date: fmtDateTime(open.decided_at), by: open.decided_by_kind === "agent" ? t("planning.changes.agent") : t("planning.changes.person") })}
                {open.decision_note && ` · ${open.decision_note}`}
              </p>
            )}
            {decide.error && <ErrorNote error={decide.error} />}
          </div>
        )}
      </Modal>
    </>
  );
}

// ----- Modèles de planning -----
function Templates({ mode, onClose, project, tasks }: { mode: "apply" | "save" | null; onClose: () => void; project: ProjectTabProps["project"]; tasks: ScheduleTask[] }) {
  const org = useCurrentOrg();
  const templatesQ = useTemplates(org.id);
  const lotsQ = useLots(project.id);
  const tradesQ = useTrades(org.id);
  const phasesQ = usePhases(project.id);
  const depsQ = useDependencies(project.id);
  const apply = useApplyTemplate(project);
  const saveAs = useSaveTemplate(org.id);
  const [templateId, setTemplateId] = useState("");
  const [start, setStart] = useState(project.start_date ?? todayIso());
  const [name, setName] = useState("");
  const templates = templatesQ.data ?? [];
  const tradeKey = (lotId: string | null) => {
    const lot = (lotsQ.data ?? []).find((l) => l.id === lotId);
    return (tradesQ.data ?? []).find((tr) => tr.id === lot?.trade_id)?.key;
  };

  const doApply = () => {
    const template = templates.find((x) => x.id === templateId);
    if (!template) return;
    const lotByTrade: Record<string, string> = {};
    for (const l of lotsQ.data ?? []) {
      const key = tradeKey(l.id);
      if (key && !lotByTrade[key]) lotByTrade[key] = l.id;
    }
    apply.mutate({ template, start, lotByTrade }, { onSuccess: onClose });
  };
  const doSave = () => {
    const deps = depsQ.data ?? [];
    const order = topologicalOrder(tasks, deps).filter((id) => tasks.find((x) => x.id === id)?.status !== "cancelled");
    const index = new Map(order.map((id, i) => [id, i]));
    const list: TemplateTask[] = order.map((id) => {
      const x = tasks.find((y) => y.id === id)!;
      const own = deps.filter((d) => d.task_id === id && index.has(d.depends_on_id));
      return {
        name: x.name,
        duration_days: x.is_milestone ? 1 : x.duration_days,
        depends_on: own.map((d) => index.get(d.depends_on_id)!),
        lag_days: own.reduce((m, d) => Math.max(m, d.lag_days), 0),
        phase: (phasesQ.data ?? []).find((p) => p.id === x.phase_id)?.name,
        trade_key: tradeKey(x.lot_id),
        is_milestone: x.is_milestone || undefined,
      };
    });
    saveAs.mutate(
      { name: name.trim(), tasks: list },
      {
        onSuccess: () => {
          setName("");
          onClose();
        },
      },
    );
  };

  return (
    <>
      <Modal
        open={mode === "apply"}
        onClose={onClose}
        title={t("planning.template.apply")}
        footer={
          <>
            <button type="button" className="btn-outline" onClick={onClose}>
              {t("common.cancel")}
            </button>
            <button type="button" className="btn-primary" disabled={!templateId || !start || apply.isPending} onClick={doApply}>
              {t("planning.template.applyAction")}
            </button>
          </>
        }
      >
        {templatesQ.isLoading ? (
          <Spinner />
        ) : templates.length === 0 ? (
          <p className="text-sm text-muted">{t("planning.template.none")}</p>
        ) : (
          <div className="grid gap-4">
            <Field label={t("planning.template.choose")}>
              <select className="input" value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
                <option value="">—</option>
                {templates.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} ({x.tasks.length})
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("planning.task.start")} hint={t("planning.template.applyHint")}>
              <input type="date" className="input" value={start} onChange={(e) => setStart(e.target.value)} />
            </Field>
          </div>
        )}
        {apply.error && (
          <div className="mt-4">
            <ErrorNote error={apply.error} />
          </div>
        )}
      </Modal>
      <Modal
        open={mode === "save"}
        onClose={onClose}
        title={t("planning.template.saveAs")}
        footer={
          <>
            <button type="button" className="btn-outline" onClick={onClose}>
              {t("common.cancel")}
            </button>
            <button type="button" className="btn-primary" disabled={!name.trim() || saveAs.isPending} onClick={doSave}>
              {t("common.save")}
            </button>
          </>
        }
      >
        <Field label={t("planning.template.name")} hint={t("planning.template.saveHint", { n: tasks.filter((x) => x.status !== "cancelled").length })}>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        {saveAs.error && (
          <div className="mt-4">
            <ErrorNote error={saveAs.error} />
          </div>
        )}
      </Modal>
    </>
  );
}
