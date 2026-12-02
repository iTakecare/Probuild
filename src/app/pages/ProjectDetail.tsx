/**
 * Fiche d'un chantier : en-tête, onglets du socle (Aperçu, Équipe) et onglets des modules (src/modules/registry.ts).
 * URL : /app/chantiers/<id>/<onglet>. Un module ne modifie pas ce fichier : il déclare son onglet dans son index.tsx.
 */
import { Link, Navigate, NavLink, Route, Routes, useParams } from "react-router-dom";
import { ArrowLeft, MapPin } from "lucide-react";
import { t } from "@/i18n";
import { useOrg } from "@/app/org";
import { useProject } from "@/app/api";
import { moduleProjectTabs } from "@/modules/registry";
import { Badge, EmptyState, ErrorNote, PageHeader, Spinner, TabBar, tabClass } from "@/components/ui";
import { STATUS_TONE, isLate } from "@/app/pages/projectStatus";
import { ProjectOverview } from "@/app/pages/ProjectOverview";
import { ProjectTeam } from "@/app/pages/ProjectTeam";

export function ProjectDetail() {
  const { projectId } = useParams();
  const { role } = useOrg();
  const { data: project, isLoading, error } = useProject(projectId);

  if (isLoading) return <Spinner />;
  if (error) return <ErrorNote error={error} />;
  if (!project) return <EmptyState title={t("projects.notFound")} action={<Link to="/app/chantiers" className="btn-outline">{t("common.back")}</Link>} />;

  const base = `/app/chantiers/${project.id}`;
  const tabs = moduleProjectTabs.filter((tab) => {
    if (tab.roles && !(role && tab.roles.includes(role))) return false;
    const flag = project.modules?.[tab.moduleKey];
    if (flag === false) return false;
    if (tab.fullOnly && project.detail_level === "simple" && flag !== true) return false;
    return true;
  });

  return (
    <>
      <PageHeader
        back={
          <Link to="/app/chantiers" className="mb-1 inline-flex items-center gap-1 text-xs text-muted hover:text-fg">
            <ArrowLeft className="h-3.5 w-3.5" />
            {t("projects.title")}
          </Link>
        }
        title={project.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {project.code && <span className="num">{project.code}</span>}
            {(project.city || project.address) && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {[project.address, [project.postal_code, project.city].filter(Boolean).join(" ")].filter(Boolean).join(", ")}
              </span>
            )}
          </span>
        }
        actions={
          <>
            {isLate(project) && <Badge tone="bad">{t("dashboard.lateProjects")}</Badge>}
            <Badge tone={STATUS_TONE[project.status]}>{t(`projects.statuses.${project.status}`)}</Badge>
          </>
        }
      />
      <TabBar>
        <NavLink to={base} end className={({ isActive }) => tabClass(isActive)}>
          {t("projects.tabs.overview")}
        </NavLink>
        {tabs.map((tab) => (
          <NavLink key={tab.key} to={`${base}/${tab.key}`} className={({ isActive }) => tabClass(isActive)}>
            {t(tab.labelKey)}
          </NavLink>
        ))}
        <NavLink to={`${base}/equipe`} className={({ isActive }) => tabClass(isActive)}>
          {t("projects.tabs.team")}
        </NavLink>
      </TabBar>
      <Routes>
        <Route index element={<ProjectOverview project={project} />} />
        <Route path="equipe" element={<ProjectTeam project={project} />} />
        {tabs.map((tab) => (
          <Route key={tab.key} path={`${tab.key}/*`} element={<tab.component project={project} />} />
        ))}
        <Route path="*" element={<Navigate to={base} replace />} />
      </Routes>
    </>
  );
}
