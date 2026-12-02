/**
 * Racine de l'espace connecté (/app) : exige une session, charge l'entreprise courante, puis monte la coquille.
 * Les comptes sans rôle de bureau sont renvoyés vers l'espace des intervenants (/espace).
 */
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { t } from "@/i18n";
import { supabaseConfigured } from "@/lib/supabase";
import { useAuth } from "@/app/auth";
import { OrgProvider, useOrg } from "@/app/org";
import { AppShell } from "@/app/AppShell";
import { Spinner } from "@/components/ui";
import { moduleRoutes } from "@/modules/registry";
import { Dashboard } from "@/app/pages/Dashboard";
import { Projects } from "@/app/pages/Projects";
import { ProjectNew } from "@/app/pages/ProjectNew";
import { ProjectDetail } from "@/app/pages/ProjectDetail";
import { Partners } from "@/app/pages/Partners";
import { Settings } from "@/app/pages/Settings";
import { Nouveautes } from "@/app/pages/Nouveautes";

export function Notice({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4">
      <div className="card max-w-md p-8 text-center">
        <h1 className="text-lg font-semibold">{title}</h1>
        <p className="mt-2 text-sm text-muted">{body}</p>
        {action && <div className="mt-5">{action}</div>}
      </div>
    </div>
  );
}

function Gate() {
  const { loading, org, role, isStaff, accesses } = useOrg();
  const { signOut } = useAuth();
  if (loading) return <Spinner />;
  const signOutButton = (
    <button type="button" className="btn-outline" onClick={() => void signOut()}>
      {t("nav.signOut")}
    </button>
  );
  // Compte technique seul : il ne sert qu'aux échanges entre applications.
  if (org && role === "overlane" && accesses.every((a) => a.membership.role === "overlane")) {
    return <Notice title={t("app.name")} body={t("auth.technicalAccount")} action={signOutButton} />;
  }
  // Ni entreprise, ni rôle de bureau : intervenant d'un chantier ou ouvrier → espace des intervenants.
  if (!org || !isStaff) return <Navigate to="/espace" replace />;

  return (
    <AppShell>
      <Routes>
        <Route index element={<Dashboard />} />
        <Route path="chantiers" element={<Projects />} />
        <Route path="chantiers/nouveau" element={<ProjectNew />} />
        <Route path="chantiers/:projectId/*" element={<ProjectDetail />} />
        <Route path="partenaires" element={<Partners />} />
        <Route path="partenaires/:partnerId" element={<Partners />} />
        <Route path="parametres" element={<Settings />} />
        <Route path="nouveautes" element={<Nouveautes />} />
        {moduleRoutes.map((r) => (
          <Route key={r.path} path={r.path} element={r.element} />
        ))}
        <Route path="*" element={<Navigate to="/app" replace />} />
      </Routes>
    </AppShell>
  );
}

export function AppRoot() {
  const { ready, userId } = useAuth();
  const location = useLocation();
  if (!supabaseConfigured) return <Notice title={t("app.name")} body={t("auth.notConfigured")} />;
  if (!ready) return <Spinner />;
  if (!userId) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return (
    <OrgProvider>
      <Gate />
    </OrgProvider>
  );
}
