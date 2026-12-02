/**
 * Espace des intervenants qui ont un compte mais ne sont pas du personnel de bureau de l'entreprise :
 * client, architecte, sous-traitant, ouvrier… Ils ne lisent QUE les vues portal_* (lignes et colonnes filtrées par rôle).
 * /espace liste leurs chantiers ; /espace/<chantier>/<rubrique> ouvre le détail (MemberProject).
 */
import { Link, Navigate, useLocation, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { LogOut, MapPin } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { run } from "@/lib/db";
import { t } from "@/i18n";
import { useAuth } from "@/app/auth";
import { fmtDate } from "@/lib/format";
import { Badge, EmptyState, ErrorNote, Spinner } from "@/components/ui";
import { MemberProject } from "./MemberProject";
import { NotificationsPanel } from "./Notifications";

export interface PortalProject {
  id: string;
  org_id: string;
  org_name: string;
  code: string;
  name: string;
  status: string;
  address: string;
  postal_code: string;
  city: string;
  start_date: string | null;
  planned_end_date: string | null;
  contractual_end_date: string | null;
  my_role: string;
}

export const usePortalProjects = (userId: string | null) =>
  useQuery({ queryKey: ["portal_projects", userId], enabled: !!userId, queryFn: () => run<PortalProject[]>(supabase.from("portal_projects").select("*").order("name")) });

export function MemberSpace() {
  const { ready, userId, email, signOut } = useAuth();
  const location = useLocation();
  const { data, isLoading, error } = usePortalProjects(userId);
  const [projectId = "", section = ""] = (useParams()["*"] ?? "").split("/");
  const project = (data ?? []).find((p) => p.id === projectId);

  if (!ready) return <Spinner />;
  if (!userId) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  return (
    <div className="min-h-screen bg-bg px-4 py-8">
      <div className="mx-auto max-w-4xl">
        <header className="mb-6 flex items-center justify-between gap-3">
          <div>
            <div className="eyebrow">{t("app.name")}</div>
            <h1 className="text-2xl font-semibold">{t("portail.spaceTitle")}</h1>
            <p className="text-sm text-muted">{email}</p>
          </div>
          <button type="button" className="btn-outline" onClick={() => void signOut()}>
            <LogOut className="h-4 w-4" />
            {t("portail.signOut")}
          </button>
        </header>
        {projectId && isLoading && <Spinner />}
        {projectId && !isLoading && !project && <EmptyState title={t("portail.space.unknownProject")} action={<Link to="/espace" className="btn-outline">{t("portail.myProjects")}</Link>} />}
        {project && <MemberProject key={project.id} project={project} section={section} />}
        {!projectId && (
          <>
            <h2 className="mb-3 text-sm font-semibold">{t("portail.myProjects")}</h2>
            {isLoading && <Spinner />}
            <ErrorNote error={error} />
            {data && data.length === 0 && <EmptyState title={t("portail.noProjects")} body={t("auth.noAccessBody")} />}
            <div className="space-y-3">
              {(data ?? []).map((p) => (
                <Link key={p.id} to={`/espace/${p.id}`} className="card block p-5 transition-shadow hover:shadow-pop">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-xs text-muted">{p.org_name}</div>
                      <div className="font-semibold">{p.name}</div>
                      <div className="mt-1 flex items-center gap-1 text-sm text-muted">
                        <MapPin className="h-3.5 w-3.5" />
                        {[p.postal_code, p.city].filter(Boolean).join(" ") || "—"}
                      </div>
                    </div>
                    <Badge tone="accent">{t(`projects.statuses.${p.status}`)}</Badge>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                    <span>{t("portail.role", { role: p.my_role === "worker" ? t("roles.org.worker") : t(`roles.project.${p.my_role}`) })}</span>
                    <span className="text-muted">
                      {t("projects.startDate")} : {fmtDate(p.start_date)} · {t("projects.plannedEnd")} : {fmtDate(p.planned_end_date)}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
            {data && data.length > 0 && (
              <div className="mt-6">
                <NotificationsPanel />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
