/** Check-lists par métier (§ 7.5) : points à cocher et photos obligatoires avant une étape clé ; dérogation réservée à un administrateur. */
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Camera, ListChecks, Plus, ShieldAlert, Trash2, X } from "lucide-react";
import type { Project } from "@/domain/types";
import { useLots, useTrades } from "@/app/api";
import { useCurrentOrg, useOrg } from "@/app/org";
import { supabase } from "@/lib/supabase";
import { run } from "@/lib/db";
import { Badge, Card, EmptyState, ErrorNote, Field, Modal, Spinner, type Tone } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { t } from "@/i18n";
import { useChecklistRuns, useChecklistTemplates, useDeleteChecklistRun, usePhotos, useSaveChecklistRun, useSaveChecklistTemplate, useStartChecklist } from "./api";
import { checklistState } from "./calc";
import { PhotoStrip } from "./parts";
import type { ChecklistAnswer, ChecklistItem, ChecklistRun, ChecklistTemplate } from "./types";

const RUN_TONE: Record<ChecklistRun["status"], Tone> = { open: "warn", complete: "ok", waived: "info" };

export function ChecklistsPanel({ project }: { project: Project }) {
  const org = useCurrentOrg();
  const { canEdit, isAdmin } = useOrg();
  const runsQ = useChecklistRuns(project.id);
  const templatesQ = useChecklistTemplates(org.id);
  const lotsQ = useLots(project.id);
  const [openId, setOpenId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [template, setTemplate] = useState<{ value: ChecklistTemplate | null } | null>(null);

  const runs = runsQ.data ?? [];
  const templates = templatesQ.data ?? [];
  const lots = lotsQ.data ?? [];
  if (runsQ.isLoading || templatesQ.isLoading) return <Spinner label={t("common.loading")} />;
  const error = runsQ.error ?? templatesQ.error;
  if (error) return <ErrorNote error={error} />;
  const open = runs.find((r) => r.id === openId) ?? null;

  return (
    <div className="space-y-5">
      <Card
        padded={false}
        title={t("suivi.checklists.runs")}
        actions={
          canEdit ? (
            <button type="button" className="btn-primary" onClick={() => setStarting(true)} disabled={templates.length === 0}>
              <Plus className="h-4 w-4" />
              {t("suivi.checklists.start")}
            </button>
          ) : undefined
        }
      >
        {runs.length === 0 ? (
          <div className="p-5">
            <EmptyState icon={<ListChecks className="h-8 w-8" />} title={t("suivi.checklists.emptyTitle")} body={templates.length ? t("suivi.checklists.emptyBody") : t("suivi.checklists.noTemplateBody")} />
          </div>
        ) : (
          <ul className="divide-y divide-line/60">
            {runs.map((r) => {
              const s = checklistState(r.answers ?? []);
              return (
                <li key={r.id}>
                  <button type="button" className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-left hover:bg-surface-2/50" onClick={() => setOpenId(r.id)}>
                    <div className="min-w-0 flex-1 basis-48">
                      <div className="truncate text-sm font-medium">{r.name}</div>
                      <div className="truncate text-xs text-muted">{lots.find((l) => l.id === r.lot_id)?.name ?? t("suivi.checklists.noLot")}</div>
                    </div>
                    <span className="num text-xs text-muted">{t("suivi.checklists.progress", { done: s.done, total: s.total })}</span>
                    {s.missingPhotos > 0 && r.status === "open" && (
                      <span className="inline-flex items-center gap-1 text-xs text-warn">
                        <Camera className="h-3 w-3" />
                        {s.missingPhotos}
                      </span>
                    )}
                    <Badge tone={RUN_TONE[r.status]}>{t(`suivi.checklists.status.${r.status}`)}</Badge>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card
        padded={false}
        title={t("suivi.checklists.templates")}
        actions={
          canEdit ? (
            <button type="button" className="btn-outline" onClick={() => setTemplate({ value: null })}>
              <Plus className="h-4 w-4" />
              {t("suivi.checklists.newTemplate")}
            </button>
          ) : undefined
        }
      >
        {templates.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted">{t("suivi.checklists.noTemplate")}</p>
        ) : (
          <ul className="divide-y divide-line/60">
            {templates.map((x) => (
              <li key={x.id}>
                <button type="button" className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-surface-2/50" onClick={() => canEdit && setTemplate({ value: x })}>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{x.name}</div>
                    <div className="truncate text-xs text-muted">{x.stage || "—"}</div>
                  </div>
                  <span className="num text-xs text-muted">{t("suivi.checklists.points", { n: x.items.length })}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="border-t border-line/60 px-5 py-3 text-xs text-faint">{t("suivi.checklists.templatesHint")}</p>
      </Card>

      {starting && <StartForm project={project} templates={templates} onClose={() => setStarting(false)} onStarted={setOpenId} />}
      {template && <TemplateForm orgId={org.id} template={template.value} onClose={() => setTemplate(null)} />}
      <RunDetail project={project} run={open} canEdit={canEdit} isAdmin={isAdmin} onClose={() => setOpenId(null)} />
    </div>
  );
}

function StartForm({ project, templates, onClose, onStarted }: { project: Project; templates: ChecklistTemplate[]; onClose: () => void; onStarted: (id: string) => void }) {
  const start = useStartChecklist(project.id);
  const lotsQ = useLots(project.id);
  /** Tâches du planning qui exigent une check-list avant de démarrer */
  const tasksQ = useQuery({ queryKey: ["schedule_tasks", project.id, "checklist"], queryFn: () => run<{ id: string; name: string; lot_id: string | null }[]>(supabase.from("schedule_tasks").select("id, name, lot_id").eq("project_id", project.id).eq("checklist_required", true).neq("status", "cancelled").order("start_date")) });
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? "");
  const [lotId, setLotId] = useState("");
  const [taskId, setTaskId] = useState("");
  const submit = () => {
    const template = templates.find((x) => x.id === templateId);
    if (!template) return;
    start.mutate(
      { template, lotId: lotId || null, taskId: taskId || null },
      {
        onSuccess: (r) => {
          onClose();
          onStarted(r.id);
        },
      },
    );
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={t("suivi.checklists.start")}
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="button" className="btn-primary" disabled={!templateId || start.isPending} onClick={submit}>
            {t("suivi.checklists.startAction")}
          </button>
        </>
      }
    >
      <div className="grid gap-4">
        <Field label={t("suivi.checklists.template")}>
          <select className="input" value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
            {templates.map((x) => (
              <option key={x.id} value={x.id}>
                {x.stage ? `${x.name} — ${x.stage}` : x.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("suivi.reserves.lot")}>
          <select className="input" value={lotId} onChange={(e) => setLotId(e.target.value)}>
            <option value="">{t("common.none")}</option>
            {(lotsQ.data ?? []).map((l) => (
              <option key={l.id} value={l.id}>
                {[l.code, l.name].filter(Boolean).join(" · ")}
              </option>
            ))}
          </select>
        </Field>
        {(tasksQ.data ?? []).length > 0 && (
          <Field label={t("suivi.checklists.task")} hint={t("suivi.checklists.taskHint")}>
            <select
              className="input"
              value={taskId}
              onChange={(e) => {
                setTaskId(e.target.value);
                const task = (tasksQ.data ?? []).find((x) => x.id === e.target.value);
                if (task?.lot_id) setLotId(task.lot_id);
              }}
            >
              <option value="">{t("common.none")}</option>
              {(tasksQ.data ?? []).map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>
      {start.error && (
        <div className="mt-4">
          <ErrorNote error={start.error} />
        </div>
      )}
    </Modal>
  );
}

function RunDetail({ project, run: r, canEdit, isAdmin, onClose }: { project: Project; run: ChecklistRun | null; canEdit: boolean; isAdmin: boolean; onClose: () => void }) {
  const { profile } = useOrg();
  const save = useSaveChecklistRun(project.id);
  const remove = useDeleteChecklistRun(project.id);
  const photosQ = usePhotos(project.id, ["checklist_run"]);
  const [reason, setReason] = useState("");
  const [waiving, setWaiving] = useState(false);
  useEffect(() => {
    setReason("");
    setWaiving(false);
    save.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r?.id]);
  const photos = useMemo(() => (photosQ.data ?? []).filter((p) => p.ref_id === r?.id), [photosQ.data, r?.id]);
  if (!r) return null;
  const answers = r.answers ?? [];
  const state = checklistState(answers);
  const open = r.status === "open";
  const editable = canEdit && open;
  const patch = (i: number, change: Partial<ChecklistAnswer>) => save.mutate({ id: r.id, answers: answers.map((a, j) => (j === i ? { ...a, ...change } : a)) });
  const toggle = (i: number, done: boolean) => patch(i, { done, done_by: done ? profile?.full_name || profile?.email || "" : "", done_at: done ? new Date().toISOString() : null });

  return (
    <Modal
      open
      onClose={onClose}
      wide
      title={
        <span className="flex items-center gap-2">
          <span className="truncate">{r.name}</span>
          <Badge tone={RUN_TONE[r.status]}>{t(`suivi.checklists.status.${r.status}`)}</Badge>
        </span>
      }
      footer={
        editable ? (
          <>
            <button type="button" className="btn-ghost mr-auto text-xs text-bad" disabled={remove.isPending} onClick={() => remove.mutate(r.id, { onSuccess: onClose })}>
              <Trash2 className="h-3.5 w-3.5" />
              {t("common.delete")}
            </button>
            {isAdmin && !state.complete && (
              <button type="button" className="btn-outline" onClick={() => setWaiving(true)}>
                <ShieldAlert className="h-4 w-4" />
                {t("suivi.checklists.waive")}
              </button>
            )}
            <button type="button" className="btn-primary" disabled={!state.complete || save.isPending} onClick={() => save.mutate({ id: r.id, status: "complete", completed_at: new Date().toISOString() }, { onSuccess: onClose })}>
              {t("suivi.checklists.complete")}
            </button>
          </>
        ) : canEdit && r.status !== "open" ? (
          <button type="button" className="btn-outline" disabled={save.isPending} onClick={() => save.mutate({ id: r.id, status: "open", completed_at: null })}>
            {t("suivi.checklists.reopen")}
          </button>
        ) : undefined
      }
    >
      <p className="mb-3 text-xs text-muted">
        {t("suivi.checklists.progress", { done: state.done, total: state.total })}
        {state.missingPhotos > 0 && ` · ${t("suivi.checklists.missingPhotos", { n: state.missingPhotos })}`}
      </p>
      <ul className="space-y-2">
        {answers.map((a, i) => {
          const own = photos.filter((p) => p.id === a.document_id || p.title === `${i + 1}. ${a.label}`);
          return (
            <li key={i} className="rounded-lg border border-line/70 px-3 py-2.5">
              <label className="flex items-start gap-2.5 text-sm">
                <input type="checkbox" className="mt-0.5 h-4 w-4" checked={a.done} disabled={!editable || save.isPending} onChange={(e) => toggle(i, e.target.checked)} />
                <span className="min-w-0 flex-1">
                  {a.label}
                  {a.photo_required && <Badge tone={a.document_id ? "ok" : "warn"} className="ml-2">{t("suivi.checklists.photoRequired")}</Badge>}
                  {a.peb && <Badge tone="info" className="ml-1">{t("suivi.checklists.peb")}</Badge>}
                  {a.done && a.done_by && <span className="block text-xs text-faint">{t("suivi.checklists.doneBy", { name: a.done_by, date: fmtDateTime(a.done_at) })}</span>}
                </span>
              </label>
              {(a.photo_required || own.length > 0 || editable) && (
                <div className="ml-6 mt-2">
                  <PhotoStrip project={project} photos={own} refType="checklist_run" refId={r.id} canAdd={editable} lotId={r.lot_id} small title={`${i + 1}. ${a.label}`} onAdded={(photo) => !a.document_id && patch(i, { document_id: photo.id })} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {r.status === "waived" && <p className="mt-3 rounded-lg bg-info/10 px-3 py-2 text-sm text-info">{t("suivi.checklists.waivedNote", { date: fmtDateTime(r.waived_at), reason: r.waiver_reason || "—" })}</p>}
      {open && !state.complete && <p className="mt-3 text-xs text-faint">{t("suivi.checklists.rule")}</p>}
      {waiving && (
        <div className="mt-4 rounded-xl border border-line/70 p-3">
          <Field label={t("suivi.checklists.waiverReason")}>
            <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
          </Field>
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" className="btn-outline" onClick={() => setWaiving(false)}>
              {t("common.cancel")}
            </button>
            <button type="button" className="btn-primary" disabled={!reason.trim() || save.isPending} onClick={() => save.mutate({ id: r.id, waive: true, waiver_reason: reason.trim() }, { onSuccess: onClose })}>
              {t("suivi.checklists.waiveAction")}
            </button>
          </div>
        </div>
      )}
      {(save.error || remove.error) && (
        <div className="mt-4">
          <ErrorNote error={save.error ?? remove.error} />
        </div>
      )}
    </Modal>
  );
}

function TemplateForm({ orgId, template, onClose }: { orgId: string; template: ChecklistTemplate | null; onClose: () => void }) {
  const save = useSaveChecklistTemplate(orgId);
  const tradesQ = useTrades(orgId);
  const [name, setName] = useState(template?.name ?? "");
  const [stage, setStage] = useState(template?.stage ?? "");
  const [tradeId, setTradeId] = useState(template?.trade_id ?? "");
  const [items, setItems] = useState<ChecklistItem[]>(template?.items ?? []);
  const [label, setLabel] = useState("");
  const add = () => {
    if (!label.trim()) return;
    setItems([...items, { label: label.trim(), photo_required: false }]);
    setLabel("");
  };
  const submit = (active = true) => {
    const all = label.trim() ? [...items, { label: label.trim(), photo_required: false }] : items;
    save.mutate({ id: template?.id, name: name.trim(), stage: stage.trim(), trade_id: tradeId || null, items: all, active }, { onSuccess: onClose });
  };
  return (
    <Modal
      open
      onClose={onClose}
      wide
      title={template ? t("suivi.checklists.editTemplate") : t("suivi.checklists.newTemplate")}
      footer={
        <>
          {template && (
            <button type="button" className="btn-ghost mr-auto text-xs text-bad" disabled={save.isPending} onClick={() => submit(false)}>
              {t("suivi.checklists.archive")}
            </button>
          )}
          <button type="button" className="btn-outline" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="button" className="btn-primary" disabled={!name.trim() || (items.length === 0 && !label.trim()) || save.isPending} onClick={() => submit(true)}>
            {t("common.save")}
          </button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("common.name")}>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus={!template} />
        </Field>
        <Field label={t("suivi.checklists.trade")}>
          <select className="input" value={tradeId} onChange={(e) => setTradeId(e.target.value)}>
            <option value="">{t("common.all")}</option>
            {(tradesQ.data ?? []).map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("suivi.checklists.stage")} hint={t("suivi.checklists.stageHint")} className="sm:col-span-2">
          <input className="input" value={stage} onChange={(e) => setStage(e.target.value)} />
        </Field>
        <div className="sm:col-span-2">
          <div className="mb-1.5 text-xs font-medium text-muted">{t("suivi.checklists.items")}</div>
          <ul className="space-y-2">
            {items.map((it, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2 rounded-lg border border-line/70 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 basis-48">{it.label}</span>
                <label className="flex items-center gap-1.5 text-xs text-muted">
                  <input type="checkbox" checked={it.photo_required} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, photo_required: e.target.checked } : x)))} />
                  {t("suivi.checklists.photoRequired")}
                </label>
                <label className="flex items-center gap-1.5 text-xs text-muted">
                  <input type="checkbox" checked={!!it.peb} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, peb: e.target.checked } : x)))} />
                  {t("suivi.checklists.peb")}
                </label>
                <button type="button" className="btn-ghost h-8 w-8 px-0" onClick={() => setItems(items.filter((_, j) => j !== i))} aria-label={t("common.remove")}>
                  <X className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex gap-2">
            <input className="input min-w-0 flex-1" value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t("suivi.checklists.itemPlaceholder")} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())} />
            <button type="button" className="btn-outline" onClick={add} disabled={!label.trim()}>
              {t("common.add")}
            </button>
          </div>
        </div>
      </div>
      {save.error && (
        <div className="mt-4">
          <ErrorNote error={save.error} />
        </div>
      )}
    </Modal>
  );
}
