import { Link } from "react-router-dom";
import { Check, Plus } from "lucide-react";
import { t } from "@/i18n";
import { useCurrentOrg, useOrg } from "@/app/org";
import { useCloseTask, useOpenTasks, useProjectTotals, useProjects } from "@/app/api";
import { fmtDate, fmtEur } from "@/lib/format";
import { OPEN_STATUSES } from "@/domain/types";
import { Badge, Card, EmptyState, ErrorNote, PageHeader, Spinner, Stat } from "@/components/ui";
import { STATUS_TONE, isLate } from "@/app/pages/projectStatus";

export function Dashboard() {
  const org = useCurrentOrg();
  const { profile, canEdit } = useOrg();
  const projects = useProjects(org.id);
  const totals = useProjectTotals(org.id);
  const tasks = useOpenTasks(org.id);
  const closeTask = useCloseTask(org.id);

  const list = projects.data ?? [];
  const open = list.filter((p) => OPEN_STATUSES.includes(p.status));
  const openIds = new Set(open.map((p) => p.id));
  const openValue = (totals.data ?? []).filter((x) => openIds.has(x.project_id)).reduce((s, x) => s + Number(x.sale_total ?? 0), 0);
  const late = open.filter(isLate).length;
  const firstName = (profile?.full_name ?? "").split(" ")[0];

  return (
    <>
      <PageHeader
        title={firstName ? t("dashboard.hello", { name: firstName }) : t("dashboard.title")}
        subtitle={org.name}
        actions={
          canEdit && (
            <Link to="/app/chantiers/nouveau" className="btn-accent">
              <Plus className="h-4 w-4" />
              {t("projects.new")}
            </Link>
          )
        }
      />
      <ErrorNote error={projects.error ?? totals.error ?? tasks.error} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={t("dashboard.activeProjects")} value={list.filter((p) => p.status === "active").length} hint={late ? `${t("dashboard.lateProjects")} : ${late}` : undefined} tone={late ? "warn" : undefined} />
        <Stat label={t("dashboard.upcomingProjects")} value={list.filter((p) => p.status === "planned" || p.status === "quote" || p.status === "lead").length} />
        <Stat label={t("dashboard.openValue")} value={fmtEur(openValue, 0)} hint={t("common.exclVat")} />
        <Stat label={t("dashboard.openTasks")} value={(tasks.data ?? []).length} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card
          title={t("dashboard.recentProjects")}
          padded={false}
          actions={
            <Link to="/app/chantiers" className="text-xs font-medium text-accent hover:underline">
              {t("dashboard.seeAll")}
            </Link>
          }
        >
          {projects.isLoading ? (
            <Spinner />
          ) : list.length === 0 ? (
            <div className="p-5">
              <EmptyState title={t("dashboard.noProjects")} />
            </div>
          ) : (
            <ul className="divide-y divide-line/70">
              {list.slice(0, 6).map((p) => (
                <li key={p.id}>
                  <Link to={`/app/chantiers/${p.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-surface-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{p.name}</div>
                      <div className="truncate text-xs text-muted">{[p.code, p.city].filter(Boolean).join(" · ")}</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {isLate(p) && <Badge tone="bad">{t("dashboard.lateProjects")}</Badge>}
                      <Badge tone={STATUS_TONE[p.status]}>{t(`projects.statuses.${p.status}`)}</Badge>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={t("dashboard.tasks")} padded={false}>
          {tasks.isLoading ? (
            <Spinner />
          ) : (tasks.data ?? []).length === 0 ? (
            <p className="p-5 text-sm text-muted">{t("dashboard.noTasks")}</p>
          ) : (
            <ul className="divide-y divide-line/70">
              {(tasks.data ?? []).slice(0, 8).map((task) => (
                <li key={task.id} className="flex items-start gap-3 px-5 py-3">
                  <button
                    type="button"
                    className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-line text-transparent hover:border-ok hover:text-ok"
                    onClick={() => closeTask.mutate(task.id)}
                    aria-label={t("dashboard.markDone")}
                    title={t("dashboard.markDone")}
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium">{task.project_id ? <Link to={`/app/chantiers/${task.project_id}`} className="hover:underline">{task.title}</Link> : task.title}</div>
                    {task.detail && <div className="line-clamp-2 text-xs text-muted">{task.detail}</div>}
                  </div>
                  {task.due_date && <span className="shrink-0 text-xs text-muted">{t("dashboard.due", { date: fmtDate(task.due_date) })}</span>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
