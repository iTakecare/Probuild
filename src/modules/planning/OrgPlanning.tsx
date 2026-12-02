/** Page « Planning » de l'entreprise : tous les chantiers sur une frise, charge des sous-traitants, indisponibilités, modèles. */
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, CalendarRange, Plus, Trash2 } from "lucide-react";
import { OPEN_STATUSES } from "@/domain/types";
import { usePartners, useProjects } from "@/app/api";
import { useCurrentOrg, useOrg } from "@/app/org";
import { Badge, Card, EmptyState, ErrorNote, Field, Modal, PageHeader, Spinner, Stat, TabBar, tabClass } from "@/components/ui";
import { fmtDate, todayIso } from "@/lib/format";
import { t } from "@/i18n";
import { useDeleteTemplate, useDeleteUnavailability, useOrgScheduleTasks, useSaveUnavailability, useTemplates, useUnavailabilities } from "./api";
import { latenessOf, parseIso, partnerOverlaps, projectDelay } from "./calc";
import { Gantt, Legend, makeScale, type GanttBar, type GanttRow } from "./Gantt";

type View = "projects" | "load" | "unavailable" | "templates";
const ZOOMS = { week: 16, month: 7 } as const;

export function OrgPlanning() {
  const org = useCurrentOrg();
  const { canEdit } = useOrg();
  const navigate = useNavigate();
  const today = todayIso();
  const projectsQ = useProjects(org.id);
  const tasksQ = useOrgScheduleTasks(org.id);
  const partnersQ = usePartners(org.id);
  const unavailableQ = useUnavailabilities(org.id);
  const [view, setView] = useState<View>("projects");
  const [zoom, setZoom] = useState<keyof typeof ZOOMS>("month");

  const projects = useMemo(() => (projectsQ.data ?? []).filter((p) => OPEN_STATUSES.includes(p.status)), [projectsQ.data]);
  const openIds = useMemo(() => new Set(projects.map((p) => p.id)), [projects]);
  const tasks = useMemo(() => (tasksQ.data ?? []).filter((x) => openIds.has(x.project_id)), [tasksQ.data, openIds]);
  const partners = partnersQ.data ?? [];
  const periods = unavailableQ.data ?? [];
  const partnerName = (id: string | null) => partners.find((p) => p.id === id)?.name ?? "—";
  const projectLabel = (id: string) => {
    const p = projects.find((x) => x.id === id);
    return p ? p.code || p.name : "";
  };

  const overlaps = useMemo(() => partnerOverlaps(tasks), [tasks]);
  const inOverlap = useMemo(() => new Set(overlaps.flatMap((o) => [o.a, o.b])), [overlaps]);
  const lateCount = tasks.filter((x) => latenessOf(x, today) !== "none").length;

  const scale = useMemo(
    () => makeScale([...tasks.flatMap((x) => [x.start_date, x.end_date]), ...projects.flatMap((p) => [p.start_date, p.planned_end_date]), ...periods.flatMap((p) => [p.date_from, p.date_to]), today], ZOOMS[zoom], today),
    [tasks, projects, periods, zoom, today],
  );

  /** Une ligne par chantier : du premier début à la dernière fin de ses tâches (ou ses dates prévues, sans planning). */
  const projectView = useMemo(() => {
    const rows: GanttRow[] = [];
    const bars: GanttBar[] = [];
    for (const p of projects) {
      const own = tasks.filter((x) => x.project_id === p.id);
      const start = own.length ? own.reduce((a, x) => (parseIso(x.start_date) < parseIso(a) ? x.start_date : a), own[0].start_date) : p.start_date;
      const end = own.length ? own.reduce((a, x) => (parseIso(x.end_date) > parseIso(a) ? x.end_date : a), own[0].end_date) : p.planned_end_date;
      const late = own.filter((x) => latenessOf(x, today) !== "none").length;
      const delay = projectDelay(own, p.contractual_end_date);
      rows.push({ kind: "task", id: p.id, label: p.name, sub: late ? t("planning.org.lateTasks", { n: late }) : own.length ? t("planning.org.taskCount", { n: own.length }) : t("planning.org.noPlanning") });
      if (!start || !end || parseIso(end) < parseIso(start)) continue;
      const done = own.length ? Math.round(own.reduce((s, x) => s + Number(x.progress_pct), 0) / own.length) : 0;
      bars.push({ id: p.id, start, end, milestone: false, tone: late || delay > 0 ? "late" : p.status === "active" ? "progress" : "planned", threatened: false, progress: done, label: p.code ? `${p.code} · ${p.name}` : p.name });
    }
    return { rows, bars };
  }, [projects, tasks, today]);

  /** Charge : un groupe par sous-traitant, une ligne par tâche (tous chantiers), plus ses indisponibilités. */
  const loadView = useMemo(() => {
    const rows: GanttRow[] = [];
    const bars: GanttBar[] = [];
    const ids = [...new Set([...tasks.map((x) => x.assigned_partner_id), ...periods.map((p) => p.partner_id)].filter((x): x is string => !!x))];
    ids.sort((a, b) => partnerName(a).localeCompare(partnerName(b)));
    for (const id of ids) {
      const own = tasks.filter((x) => x.assigned_partner_id === id && !x.is_milestone).sort((a, b) => parseIso(a.start_date) - parseIso(b.start_date));
      const off = periods.filter((p) => p.partner_id === id);
      if (!own.length && !off.length) continue;
      rows.push({ kind: "group", id: `g-${id}`, label: partnerName(id) });
      for (const x of own) {
        rows.push({ kind: "task", id: x.id, label: x.name, sub: projectLabel(x.project_id) });
        bars.push({ id: x.id, start: x.start_date, end: x.end_date, milestone: false, tone: inOverlap.has(x.id) ? "late" : x.status === "done" ? "done" : x.status === "in_progress" ? "progress" : "planned", threatened: false, progress: 0, label: `${projectLabel(x.project_id)} · ${x.name}` });
      }
      for (const p of off) {
        rows.push({ kind: "task", id: `u-${p.id}`, label: t("planning.org.unavailable"), sub: `${fmtDate(p.date_from)} – ${fmtDate(p.date_to)}` });
        bars.push({ id: `u-${p.id}`, start: p.date_from, end: p.date_to, milestone: false, tone: "cancelled", threatened: false, progress: 0, label: t("planning.org.unavailable") });
      }
    }
    return { rows, bars };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, periods, partners, projects, inOverlap]);

  if (projectsQ.isLoading || tasksQ.isLoading) return <Spinner label={t("common.loading")} />;
  const error = projectsQ.error ?? tasksQ.error ?? partnersQ.error ?? unavailableQ.error;

  const zoomSwitch = (
    <div className="mb-3 inline-flex rounded-xl border border-line p-0.5">
      {(Object.keys(ZOOMS) as (keyof typeof ZOOMS)[]).map((z) => (
        <button key={z} type="button" onClick={() => setZoom(z)} className={`rounded-lg px-2.5 py-1 text-xs font-medium ${zoom === z ? "bg-fg text-bg" : "text-muted"}`}>
          {t(`planning.zoom.${z}`)}
        </button>
      ))}
    </div>
  );
  const openProject = (id: string) => navigate(`/app/chantiers/${id}/planning`);

  return (
    <div>
      <PageHeader title={t("planning.title")} subtitle={t("planning.org.subtitle")} />
      {error ? <ErrorNote error={error} /> : null}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("planning.org.openProjects")} value={projects.length} />
        <Stat label={t("planning.stat.late")} value={lateCount} tone={lateCount ? "bad" : "ok"} />
        <Stat label={t("planning.org.overlaps")} value={overlaps.length} tone={overlaps.length ? "bad" : "ok"} hint={t("planning.org.overlapsHint")} />
        <Stat label={t("planning.org.unavailabilities")} value={periods.filter((p) => parseIso(p.date_to) >= parseIso(today)).length} />
      </div>

      <TabBar>
        {(["projects", "load", "unavailable", "templates"] as View[]).map((v) => (
          <button key={v} type="button" className={tabClass(view === v)} onClick={() => setView(v)}>
            {t(`planning.org.view.${v}`)}
            {v === "load" && overlaps.length > 0 && <Badge tone="bad" className="ml-1.5">{overlaps.length}</Badge>}
          </button>
        ))}
      </TabBar>

      {view === "projects" && (
        <>
          {zoomSwitch}
          <Gantt rows={projectView.rows} bars={projectView.bars} links={[]} scale={scale} today={today} canEdit={false} onOpen={openProject} onMove={() => undefined} empty={<EmptyState icon={<CalendarRange className="h-8 w-8" />} title={t("planning.org.emptyTitle")} body={t("planning.org.emptyBody")} />} />
          {projectView.rows.length > 0 && <Legend />}
        </>
      )}

      {view === "load" && (
        <>
          {overlaps.length > 0 && (
            <div className="mb-3 space-y-1.5">
              {overlaps.map((o) => {
                const a = tasks.find((x) => x.id === o.a);
                const b = tasks.find((x) => x.id === o.b);
                return (
                  <div key={`${o.a}-${o.b}`} className="flex items-start gap-2 rounded-lg bg-bad/10 px-3 py-2 text-sm text-bad">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      {t("planning.org.overlap", {
                        partner: partnerName(o.partner_id),
                        from: fmtDate(o.from),
                        to: fmtDate(o.to),
                        a: `${projectLabel(a?.project_id ?? "")} · ${a?.name ?? ""}`,
                        b: `${projectLabel(b?.project_id ?? "")} · ${b?.name ?? ""}`,
                      })}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          {zoomSwitch}
          <Gantt
            rows={loadView.rows}
            bars={loadView.bars}
            links={[]}
            scale={scale}
            today={today}
            canEdit={false}
            onOpen={(id) => {
              const task = tasks.find((x) => x.id === id);
              if (task) openProject(task.project_id);
            }}
            onMove={() => undefined}
            empty={<EmptyState title={t("planning.org.loadEmptyTitle")} body={t("planning.org.loadEmptyBody")} />}
          />
        </>
      )}

      {view === "unavailable" && <Unavailabilities orgId={org.id} canEdit={canEdit} today={today} />}
      {view === "templates" && <TemplateList orgId={org.id} canEdit={canEdit} />}
    </div>
  );
}

function Unavailabilities({ orgId, canEdit, today }: { orgId: string; canEdit: boolean; today: string }) {
  const q = useUnavailabilities(orgId);
  const partnersQ = usePartners(orgId);
  const save = useSaveUnavailability(orgId);
  const remove = useDeleteUnavailability(orgId);
  const [open, setOpen] = useState(false);
  const [partnerId, setPartnerId] = useState("");
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const partners = (partnersQ.data ?? []).filter((p) => p.kind === "subcontractor" && p.status !== "archived");
  const list = q.data ?? [];
  const name = (id: string) => (partnersQ.data ?? []).find((p) => p.id === id)?.name ?? "—";
  const valid = !!partnerId && !!from && !!to && parseIso(to) >= parseIso(from);

  if (q.isLoading) return <Spinner label={t("common.loading")} />;
  return (
    <>
      <Card
        padded={false}
        title={t("planning.unavailable.title")}
        actions={
          canEdit ? (
            <button
              type="button"
              className="btn-outline"
              onClick={() => {
                save.reset();
                setOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              {t("common.add")}
            </button>
          ) : undefined
        }
      >
        <p className="border-b border-line/60 px-5 py-3 text-xs text-muted">{t("planning.unavailable.intro")}</p>
        {q.error || remove.error ? (
          <div className="p-4">
            <ErrorNote error={q.error ?? remove.error} />
          </div>
        ) : null}
        {list.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted">{t("planning.unavailable.empty")}</p>
        ) : (
          <ul className="divide-y divide-line/60">
            {list.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                <span className="min-w-0 flex-1 truncate font-medium">{name(p.partner_id)}</span>
                <span className="num text-muted">
                  {fmtDate(p.date_from)} – {fmtDate(p.date_to)}
                </span>
                {parseIso(p.date_to) < parseIso(today) && <Badge>{t("planning.unavailable.past")}</Badge>}
                {canEdit && (
                  <button type="button" className="btn-ghost h-8 w-8 px-0" onClick={() => remove.mutate(p.id)} disabled={remove.isPending} aria-label={t("common.delete")}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t("planning.unavailable.add")}
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setOpen(false)}>
              {t("common.cancel")}
            </button>
            <button type="button" className="btn-primary" disabled={!valid || save.isPending} onClick={() => save.mutate({ partner_id: partnerId, date_from: from, date_to: to }, { onSuccess: () => setOpen(false) })}>
              {t("common.save")}
            </button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("planning.task.partner")} className="sm:col-span-2">
            <select className="input" value={partnerId} onChange={(e) => setPartnerId(e.target.value)}>
              <option value="">—</option>
              {partners.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("planning.unavailable.from")}>
            <input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label={t("planning.unavailable.to")}>
            <input type="date" className="input" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          </Field>
        </div>
        {save.error && (
          <div className="mt-4">
            <ErrorNote error={save.error} />
          </div>
        )}
      </Modal>
    </>
  );
}

function TemplateList({ orgId, canEdit }: { orgId: string; canEdit: boolean }) {
  const q = useTemplates(orgId);
  const remove = useDeleteTemplate(orgId);
  if (q.isLoading) return <Spinner label={t("common.loading")} />;
  if (q.error) return <ErrorNote error={q.error} />;
  const list = q.data ?? [];
  if (!list.length) return <EmptyState title={t("planning.template.emptyTitle")} body={t("planning.template.emptyBody")} />;
  return (
    <Card padded={false} title={t("planning.template.title")}>
      {remove.error && (
        <div className="p-4">
          <ErrorNote error={remove.error} />
        </div>
      )}
      <ul className="divide-y divide-line/60">
        {list.map((x) => (
          <li key={x.id} className="flex items-center gap-3 px-5 py-3 text-sm">
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{x.name}</div>
              <div className="truncate text-xs text-muted">
                {t("planning.org.taskCount", { n: x.tasks.length })} · {x.tasks.slice(0, 4).map((k) => k.name).join(", ")}
                {x.tasks.length > 4 ? "…" : ""}
              </div>
            </div>
            {canEdit && (
              <button type="button" className="btn-ghost h-8 w-8 px-0" onClick={() => remove.mutate(x.id)} disabled={remove.isPending} aria-label={t("common.delete")}>
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
