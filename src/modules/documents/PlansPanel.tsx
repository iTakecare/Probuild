/** Plans du chantier : la dernière version fait foi, les précédentes restent consultables ; points numérotés sur le plan. */
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Check, Eye, History, MapPin, Map as MapIcon, Pencil, Plus, Trash2, Upload, X } from "lucide-react";
import { t } from "@/i18n";
import { useOrg } from "@/app/org";
import { useLots, useProjectMembers } from "@/app/api";
import { fmtDate, fmtDateTime, todayIso } from "@/lib/format";
import type { Project, ProjectRole } from "@/domain/types";
import { Badge, Card, EmptyState, ErrorNote, Field, Modal, Spinner } from "@/components/ui";
import { markPlanVersionSeen, useDeleteAnnotation, usePlanAnnotations, usePlans, usePlanVersions, usePlanViews, usePublishPlanVersion, useSaveAnnotation, useSavePlan } from "./api";
import { ANNOTATION_KINDS, type Plan, type PlanAnnotation, type PlanVersion } from "./types";
import { RolesPicker } from "./DocumentsPanel";
import { PlanCanvas } from "./PlanCanvas";

const PLAN_ROLES: ProjectRole[] = ["client", "architect", "project_manager", "subcontractor", "coordinator", "engineer", "peb_certifier", "surveyor"];
const DEFAULT_ROLES: ProjectRole[] = ["architect", "project_manager", "subcontractor", "coordinator", "engineer"];

interface Draft {
  plan?: Plan;
  /** true : on modifie la fiche du plan sans déposer de version */
  metaOnly?: boolean;
  title: string;
  discipline: string;
  lot_id: string | null;
  visible_to: ProjectRole[];
  file: File | null;
  index_label: string;
  author: string;
  version_date: string;
}

export const statusTone = (s: string) => (s === "closed" ? "ok" : s === "answered" ? "info" : "bad") as "ok" | "info" | "bad";

/** Indice suivant : A → B, 3 → 4 ; sinon vide. */
const nextIndex = (label: string) => {
  if (/^\d+$/.test(label)) return String(Number(label) + 1);
  if (/^[A-Ya-y]$/.test(label)) return String.fromCharCode(label.charCodeAt(0) + 1);
  return "";
};

export function PlansPanel({ project }: { project: Project }) {
  const { canEdit } = useOrg();
  const plans = usePlans(project.id);
  const versions = usePlanVersions(project.id);
  const annotations = usePlanAnnotations(project.id);
  const lots = useLots(project.id);
  const publish = usePublishPlanVersion(project.org_id, project.id);
  const savePlan = useSavePlan(project.id);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const lotName = useMemo(() => new Map((lots.data ?? []).map((l) => [l.id, `${l.code} ${l.name}`.trim()])), [lots.data]);
  const versionsOf = (planId: string) => (versions.data ?? []).filter((v) => v.plan_id === planId);
  const currentOf = (planId: string) => versionsOf(planId).find((v) => v.status === "current") ?? versionsOf(planId)[0];
  const openCount = (planId: string) => {
    const ids = new Set(versionsOf(planId).map((v) => v.id));
    return (annotations.data ?? []).filter((a) => ids.has(a.plan_version_id) && a.status === "open").length;
  };
  const opened = (plans.data ?? []).find((p) => p.id === openId) ?? null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    const meta = { title: draft.title.trim(), discipline: draft.discipline.trim(), lot_id: draft.lot_id, visible_to: draft.visible_to };
    if (draft.metaOnly && draft.plan) return savePlan.mutate({ id: draft.plan.id, ...meta }, { onSuccess: () => setDraft(null) });
    if (!draft.file) return;
    publish.mutate({ plan: draft.plan, planValues: meta, file: draft.file, index_label: draft.index_label.trim(), author: draft.author.trim(), version_date: draft.version_date }, { onSuccess: () => setDraft(null) });
  };
  const busy = publish.isPending || savePlan.isPending;

  if (opened) return <PlanDetail project={project} plan={opened} versions={versionsOf(opened.id)} onBack={() => setOpenId(null)} onNewVersion={() => setDraft(newVersionDraft(opened, currentOf(opened.id)))} modal={renderModal()} />;

  function newVersionDraft(plan: Plan, current?: PlanVersion): Draft {
    return { plan, title: plan.title, discipline: plan.discipline, lot_id: plan.lot_id, visible_to: plan.visible_to, file: null, index_label: nextIndex(current?.index_label ?? ""), author: current?.author ?? "", version_date: todayIso() };
  }

  function renderModal() {
    return (
      <Modal open={!!draft} onClose={() => setDraft(null)} title={draft?.metaOnly ? t("documents.plans.editPlan") : draft?.plan ? t("documents.plans.newVersionOf", { title: draft.plan.title }) : t("documents.plans.newPlan")}>
        {draft && (
          <form onSubmit={submit} className="space-y-4">
            {(!draft.plan || draft.metaOnly) && (
              <>
                <Field label={t("documents.plans.title")}>
                  <input className="input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} required />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t("documents.plans.discipline")} hint={t("documents.plans.disciplineHelp")}>
                    <input className="input" value={draft.discipline} onChange={(e) => setDraft({ ...draft, discipline: e.target.value })} />
                  </Field>
                  <Field label={t("documents.lot")}>
                    <select className="input" value={draft.lot_id ?? ""} onChange={(e) => setDraft({ ...draft, lot_id: e.target.value || null })}>
                      <option value="">{t("documents.wholeProject")}</option>
                      {(lots.data ?? []).map((l) => (
                        <option key={l.id} value={l.id}>
                          {lotName.get(l.id)}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <div>
                  <div className="mb-1.5 text-xs font-medium text-muted">{t("documents.visibleTo")}</div>
                  <RolesPicker value={draft.visible_to} onChange={(v) => setDraft({ ...draft, visible_to: v })} roles={PLAN_ROLES} />
                  <p className="mt-1.5 text-xs text-faint">{t("documents.plans.visibleHelp")}</p>
                </div>
              </>
            )}
            {!draft.metaOnly && (
              <>
                <Field label={t("documents.plans.file")} hint={t("documents.plans.fileHelp")}>
                  <input className="input h-auto py-2" type="file" accept=".pdf,image/*,.dwg,.ifc" required onChange={(e) => setDraft({ ...draft, file: e.target.files?.[0] ?? null })} />
                </Field>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label={t("documents.plans.index")}>
                    <input className="input" value={draft.index_label} onChange={(e) => setDraft({ ...draft, index_label: e.target.value })} required />
                  </Field>
                  <Field label={t("common.date")}>
                    <input className="input" type="date" value={draft.version_date} onChange={(e) => setDraft({ ...draft, version_date: e.target.value })} required />
                  </Field>
                  <Field label={t("documents.plans.author")}>
                    <input className="input" value={draft.author} onChange={(e) => setDraft({ ...draft, author: e.target.value })} />
                  </Field>
                </div>
                {draft.plan && <p className="text-xs text-muted">{t("documents.plans.supersedeNote")}</p>}
              </>
            )}
            <ErrorNote error={publish.error ?? savePlan.error} />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-outline" onClick={() => setDraft(null)}>
                {t("common.cancel")}
              </button>
              <button type="submit" className="btn-accent" disabled={busy}>
                {busy ? t("common.saving") : draft.metaOnly ? t("common.save") : t("documents.plans.publish")}
              </button>
            </div>
          </form>
        )}
      </Modal>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">{t("documents.plans.intro")}</p>
        {canEdit && (
          <button type="button" className="btn-accent" onClick={() => setDraft({ title: "", discipline: "", lot_id: null, visible_to: DEFAULT_ROLES, file: null, index_label: "A", author: "", version_date: todayIso() })}>
            <Plus className="h-4 w-4" />
            {t("documents.plans.newPlan")}
          </button>
        )}
      </div>
      <ErrorNote error={plans.error ?? versions.error} />
      {plans.isLoading || versions.isLoading ? (
        <Spinner />
      ) : (plans.data ?? []).length === 0 ? (
        <EmptyState icon={<MapIcon className="h-8 w-8" />} title={t("documents.plans.empty")} body={t("documents.plans.emptyBody")} />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {(plans.data ?? []).map((p) => {
            const cur = currentOf(p.id);
            const n = openCount(p.id);
            return (
              <div key={p.id} className="card p-4">
                <div className="flex items-start justify-between gap-2">
                  <button type="button" className="min-w-0 text-left" onClick={() => setOpenId(p.id)}>
                    <div className="truncate font-semibold">{p.title}</div>
                    <div className="mt-0.5 truncate text-xs text-muted">{[p.discipline, p.lot_id ? lotName.get(p.lot_id) : t("documents.wholeProject")].filter(Boolean).join(" · ")}</div>
                  </button>
                  {cur ? <Badge tone="accent">{t("documents.plans.indexBadge", { index: cur.index_label })}</Badge> : <Badge tone="warn">{t("documents.plans.noVersion")}</Badge>}
                </div>
                <div className="mt-2 text-xs text-muted">
                  {cur && t("documents.plans.versionLine", { date: fmtDate(cur.version_date), author: cur.author || "—", count: versionsOf(p.id).length })}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {n > 0 ? <Badge tone="bad">{t("documents.plans.openPoints", { count: n })}</Badge> : <Badge tone="ok">{t("documents.plans.noOpenPoint")}</Badge>}
                  <div className="ml-auto flex gap-1">
                    <button type="button" className="btn-outline h-8 px-3 text-xs" onClick={() => setOpenId(p.id)}>
                      <Eye className="h-3.5 w-3.5" />
                      {t("common.open")}
                    </button>
                    {canEdit && (
                      <>
                        <button type="button" className="btn-outline h-8 px-3 text-xs" onClick={() => setDraft(newVersionDraft(p, cur))}>
                          <Upload className="h-3.5 w-3.5" />
                          {t("documents.plans.newVersion")}
                        </button>
                        <button type="button" className="btn-ghost h-8 w-8 px-0" onClick={() => setDraft({ ...newVersionDraft(p, cur), metaOnly: true })} aria-label={t("common.edit")} title={t("common.edit")}>
                          <Pencil className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {renderModal()}
    </div>
  );
}

function PlanDetail({ project, plan, versions, onBack, onNewVersion, modal }: { project: Project; plan: Plan; versions: PlanVersion[]; onBack: () => void; onNewVersion: () => void; modal: ReactNode }) {
  const { canEdit } = useOrg();
  const annotations = usePlanAnnotations(project.id);
  const views = usePlanViews(project.id);
  const lots = useLots(project.id);
  const members = useProjectMembers(project.id);
  const save = useSaveAnnotation(project.id);
  const remove = useDeleteAnnotation(project.id);
  const current = versions.find((v) => v.status === "current") ?? versions[0];
  const [versionId, setVersionId] = useState<string | null>(null);
  const version = versions.find((v) => v.id === versionId) ?? current;
  const [selected, setSelected] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [point, setPoint] = useState<Partial<PlanAnnotation> | null>(null);
  // Ouvrir une version la marque comme vue par la personne connectée.
  const seenId = version?.id;
  const refetchViews = views.refetch;
  useEffect(() => {
    if (seenId) void markPlanVersionSeen(seenId).then(() => refetchViews());
  }, [seenId, refetchViews]);

  const lotName = useMemo(() => new Map((lots.data ?? []).map((l) => [l.id, `${l.code} ${l.name}`.trim()])), [lots.data]);
  const memberName = useMemo(() => new Map((members.data ?? []).map((m) => [m.id, m.display_name || t(`roles.project.${m.role}`)])), [members.data]);
  // Les points suivent le plan d'un indice à l'autre : on montre tous ceux du plan, en signalant l'indice d'origine.
  const versionIds = useMemo(() => new Set(versions.map((v) => v.id)), [versions]);
  const indexOf = useMemo(() => new Map(versions.map((v) => [v.id, v.index_label])), [versions]);
  const points = (annotations.data ?? []).filter((a) => versionIds.has(a.plan_version_id));
  const viewers = (views.data ?? []).filter((v) => v.plan_version_id === version?.id);
  const sel = points.find((p) => p.id === selected) ?? null;

  const submitPoint = (e: FormEvent) => {
    e.preventDefault();
    if (!point || !version) return;
    save.mutate(
      point.id
        ? { id: point.id, kind: point.kind, body: point.body, lot_id: point.lot_id ?? null, assigned_member_id: point.assigned_member_id ?? null, answer: point.answer ?? "", status: point.status }
        : { plan_version_id: version.id, page: point.page, x: point.x, y: point.y, kind: point.kind ?? "question", body: point.body ?? "", lot_id: point.lot_id ?? null, assigned_member_id: point.assigned_member_id ?? null, status: "open" },
      {
        onSuccess: (row) => {
          setPoint(null);
          setAdding(false);
          setSelected(row.id);
        },
      },
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-ghost h-8 px-2 text-sm" onClick={onBack}>
          ← {t("documents.plans.backToList")}
        </button>
        <h2 className="min-w-0 flex-1 truncate text-lg font-semibold">{plan.title}</h2>
        {canEdit && (
          <button type="button" className="btn-outline" onClick={onNewVersion}>
            <Upload className="h-4 w-4" />
            {t("documents.plans.newVersion")}
          </button>
        )}
      </div>

      {!version ? (
        <EmptyState title={t("documents.plans.noVersion")} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <History className="h-4 w-4 text-muted" />
              <select className="input h-9 w-auto" value={version.id} onChange={(e) => { setVersionId(e.target.value); setSelected(null); }} aria-label={t("documents.plans.versions")}>
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {t("documents.plans.versionOption", { index: v.index_label, date: fmtDate(v.version_date) })}
                    {v.status === "current" ? ` — ${t("documents.plans.current")}` : v.status === "superseded" ? ` — ${t("documents.plans.superseded")}` : ""}
                  </option>
                ))}
              </select>
              {version.status === "current" ? <Badge tone="ok">{t("documents.plans.currentBadge")}</Badge> : <Badge tone="warn">{t("documents.plans.supersededBadge")}</Badge>}
              {canEdit && (
                <button type="button" className={adding ? "btn-accent ml-auto h-9" : "btn-outline ml-auto h-9"} onClick={() => { setAdding(!adding); setPoint(null); }}>
                  {adding ? <X className="h-4 w-4" /> : <MapPin className="h-4 w-4" />}
                  {adding ? t("common.cancel") : t("documents.plans.addPoint")}
                </button>
              )}
            </div>
            {adding && !point && <p className="rounded-lg bg-accent/10 px-3 py-2 text-sm text-accent">{t("documents.plans.pickHelp")}</p>}
            <PlanCanvas
              path={version.file_path}
              format={version.format}
              pins={points}
              selectedId={selected}
              onSelect={setSelected}
              onPick={adding ? (at) => setPoint({ ...at, kind: "question", body: "", lot_id: plan.lot_id }) : undefined}
              pending={point && !point.id && point.x !== undefined && point.y !== undefined ? { page: point.page ?? 1, x: point.x, y: point.y } : null}
            />
          </div>

          <div className="space-y-4">
            <Card title={t("documents.plans.points", { count: points.length })} padded={false}>
              <ErrorNote error={annotations.error ?? remove.error} />
              {points.length === 0 ? (
                <p className="p-4 text-sm text-muted">{t("documents.plans.noPoints")}</p>
              ) : (
                <ul className="max-h-[50vh] divide-y divide-line/70 overflow-y-auto">
                  {points.map((p) => (
                    <li key={p.id} className={`px-4 py-3 ${selected === p.id ? "bg-accent/5" : ""}`}>
                      <button type="button" className="flex w-full items-start gap-2 text-left" onClick={() => setSelected(p.id)}>
                        <span className={`num mt-0.5 flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[11px] font-bold text-white ${p.status === "closed" ? "bg-ok" : p.status === "answered" ? "bg-info" : "bg-bad"}`}>{p.number}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm">{p.body || "—"}</span>
                          <span className="mt-0.5 block text-xs text-muted">
                            {[t(`documents.kinds.${p.kind}`), p.lot_id ? lotName.get(p.lot_id) : "", p.assigned_member_id ? memberName.get(p.assigned_member_id) : "", t("documents.plans.fromIndex", { index: indexOf.get(p.plan_version_id) ?? "—" })].filter(Boolean).join(" · ")}
                          </span>
                          {p.answer && <span className="mt-1 block rounded-md bg-surface-2 px-2 py-1 text-xs">{p.answer}</span>}
                        </span>
                        <Badge tone={statusTone(p.status)}>{t(`documents.pointStatuses.${p.status}`)}</Badge>
                      </button>
                      {canEdit && sel?.id === p.id && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {p.status !== "closed" && (
                            <button type="button" className="btn-outline h-8 px-2.5 text-xs" onClick={() => save.mutate({ id: p.id, status: "closed" })}>
                              <Check className="h-3.5 w-3.5" />
                              {t("documents.plans.closePoint")}
                            </button>
                          )}
                          {p.status === "closed" && (
                            <button type="button" className="btn-outline h-8 px-2.5 text-xs" onClick={() => save.mutate({ id: p.id, status: "open" })}>
                              {t("documents.plans.reopenPoint")}
                            </button>
                          )}
                          <button type="button" className="btn-outline h-8 px-2.5 text-xs" onClick={() => setPoint(p)}>
                            <Pencil className="h-3.5 w-3.5" />
                            {t("documents.plans.answerPoint")}
                          </button>
                          <button type="button" className="btn-ghost h-8 w-8 px-0 text-bad" onClick={() => window.confirm(t("documents.plans.deletePointConfirm")) && remove.mutate(p.id)} aria-label={t("common.delete")}>
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card title={t("documents.plans.seenBy", { index: version.index_label })}>
              {viewers.length === 0 ? (
                <p className="text-sm text-muted">{t("documents.plans.seenByNobody")}</p>
              ) : (
                <ul className="space-y-1.5 text-sm">
                  {viewers.map((v) => (
                    <li key={v.id} className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span>
                        {v.viewer_name || "—"} <span className="text-xs text-muted">{roleLabel(v.viewer_role)}</span>
                      </span>
                      <span className="num text-xs text-muted">{fmtDateTime(v.first_seen_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-xs text-faint">{t("documents.plans.seenHelp")}</p>
            </Card>
          </div>
        </div>
      )}

      <Modal open={!!point} onClose={() => setPoint(null)} title={point?.id ? t("documents.plans.pointTitle", { number: point.number ?? "" }) : t("documents.plans.addPoint")}>
        {point && (
          <form onSubmit={submitPoint} className="space-y-4">
            <Field label={t("documents.plans.kind")}>
              <select className="input" value={point.kind ?? "question"} onChange={(e) => setPoint({ ...point, kind: e.target.value })}>
                {ANNOTATION_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {t(`documents.kinds.${k}`)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("documents.plans.pointBody")}>
              <textarea className="input h-24 py-2" value={point.body ?? ""} onChange={(e) => setPoint({ ...point, body: e.target.value })} required />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("documents.lot")}>
                <select className="input" value={point.lot_id ?? ""} onChange={(e) => setPoint({ ...point, lot_id: e.target.value || null })}>
                  <option value="">—</option>
                  {(lots.data ?? []).map((l) => (
                    <option key={l.id} value={l.id}>
                      {lotName.get(l.id)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t("documents.plans.assignee")}>
                <select className="input" value={point.assigned_member_id ?? ""} onChange={(e) => setPoint({ ...point, assigned_member_id: e.target.value || null })}>
                  <option value="">—</option>
                  {(members.data ?? []).filter((m) => m.status !== "removed").map((m) => (
                    <option key={m.id} value={m.id}>
                      {memberName.get(m.id)}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            {point.id && (
              <>
                <Field label={t("documents.plans.answer")}>
                  <textarea className="input h-20 py-2" value={point.answer ?? ""} onChange={(e) => setPoint({ ...point, answer: e.target.value, status: point.status === "open" && e.target.value.trim() ? "answered" : point.status })} />
                </Field>
                <Field label={t("common.status")}>
                  <select className="input" value={point.status ?? "open"} onChange={(e) => setPoint({ ...point, status: e.target.value as PlanAnnotation["status"] })}>
                    {(["open", "answered", "closed"] as const).map((s) => (
                      <option key={s} value={s}>
                        {t(`documents.pointStatuses.${s}`)}
                      </option>
                    ))}
                  </select>
                </Field>
              </>
            )}
            <ErrorNote error={save.error} />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-outline" onClick={() => setPoint(null)}>
                {t("common.cancel")}
              </button>
              <button type="submit" className="btn-accent" disabled={save.isPending}>
                {save.isPending ? t("common.saving") : t("common.save")}
              </button>
            </div>
          </form>
        )}
      </Modal>
      {modal}
    </div>
  );
}

const ORG_ROLES = ["admin", "works_manager", "site_manager", "accountant", "worker", "overlane"];
export const roleLabel = (role: string) => (!role ? "" : ORG_ROLES.includes(role) ? t(`roles.org.${role}`) : t(`roles.project.${role}`));
