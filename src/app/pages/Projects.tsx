import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { HardHat, Plus, Search, Trash2 } from "lucide-react";
import { t } from "@/i18n";
import { useCurrentOrg, useOrg } from "@/app/org";
import { usePartners, useProjectTotals, useProjects } from "@/app/api";
import { fmtDate, fmtEur } from "@/lib/format";
import { OPEN_STATUSES, PROJECT_STATUSES, type Project, type ProjectStatus } from "@/domain/types";
import { Badge, EmptyState, ErrorNote, PageHeader, Spinner } from "@/components/ui";
import { STATUS_TONE, isLate } from "@/app/pages/projectStatus";
import { ProjectDeleteModal } from "@/app/pages/ProjectDeleteModal";

type Filter = "open" | "all" | ProjectStatus;

export function Projects() {
  const org = useCurrentOrg();
  const { canEdit, isAdmin } = useOrg();
  const projects = useProjects(org.id);
  const totals = useProjectTotals(org.id);
  const partners = usePartners(org.id);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [deleting, setDeleting] = useState<Project | null>(null);

  const totalOf = useMemo(() => new Map((totals.data ?? []).map((x) => [x.project_id, x])), [totals.data]);
  const partnerName = useMemo(() => new Map((partners.data ?? []).map((p) => [p.id, p.name])), [partners.data]);

  const list = (projects.data ?? []).filter((p) => {
    if (filter === "open" ? !OPEN_STATUSES.includes(p.status) : filter !== "all" && p.status !== filter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [p.name, p.code, p.city, p.client_partner_id ? partnerName.get(p.client_partner_id) : ""].some((v) => (v ?? "").toLowerCase().includes(q));
  });

  const newButton = canEdit && (
    <Link to="/app/chantiers/nouveau" className="btn-accent">
      <Plus className="h-4 w-4" />
      {t("projects.new")}
    </Link>
  );

  return (
    <>
      <PageHeader title={t("projects.title")} subtitle={t("projects.subtitle", { n: (projects.data ?? []).length })} actions={newButton} />
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-faint" />
          <input className="input pl-9" placeholder={t("projects.searchPlaceholder")} value={search} onChange={(e) => setSearch(e.target.value)} aria-label={t("common.search")} />
        </div>
        <select className="input w-auto" value={filter} onChange={(e) => setFilter(e.target.value as Filter)} aria-label={t("projects.status")}>
          <option value="all">{t("projects.filterAll")}</option>
          <option value="open">{t("projects.filterOpen")}</option>
          {PROJECT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {t(`projects.statuses.${s}`)}
            </option>
          ))}
        </select>
      </div>
      <ErrorNote error={projects.error} />
      {projects.isLoading ? (
        <Spinner />
      ) : list.length === 0 ? (
        <EmptyState
          icon={<HardHat className="h-8 w-8" />}
          title={(projects.data ?? []).length === 0 ? t("projects.empty") : t("projects.emptyFiltered")}
          action={(projects.data ?? []).length === 0 ? newButton : undefined}
        />
      ) : (
        <div className="card divide-y divide-line/70 overflow-hidden">
          {list.map((p) => {
            const tot = totalOf.get(p.id);
            return (
              <div key={p.id} className="flex items-center hover:bg-surface-2">
                <Link to={`/app/chantiers/${p.id}`} className={`flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4 pl-5 ${isAdmin ? "pr-2" : "pr-5"}`}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-medium">{p.name}</span>
                      {p.loge_property_id && <Badge tone="info">Loge</Badge>}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-muted">
                      {[p.code, p.client_partner_id ? partnerName.get(p.client_partner_id) : t("projects.noClient"), [p.postal_code, p.city].filter(Boolean).join(" ")].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  <div className="hidden text-right text-xs text-muted sm:block">
                    <div>
                      {t("projects.plannedEnd")} : {fmtDate(p.planned_end_date)}
                    </div>
                    <div className="num text-sm font-medium text-fg">{tot ? fmtEur(Number(tot.sale_total), 0) : "—"}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {isLate(p) && <Badge tone="bad">{t("dashboard.lateProjects")}</Badge>}
                    <Badge tone={STATUS_TONE[p.status]}>{t(`projects.statuses.${p.status}`)}</Badge>
                  </div>
                </Link>
                {isAdmin && (
                  <button type="button" className="mr-3 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-faint hover:bg-bad/10 hover:text-bad" title={t("projects.delete.action")} aria-label={`${t("projects.delete.action")} : ${p.name}`} onClick={() => setDeleting(p)}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {deleting && <ProjectDeleteModal project={deleting} onClose={() => setDeleting(null)} />}
    </>
  );
}
