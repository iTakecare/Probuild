import { BookOpen } from "lucide-react";
import { NavLink, Navigate, Route, Routes } from "react-router-dom";
import type { ModuleDef, ProjectTabProps } from "@/modules/types";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { fr } from "./fr";
import { StructureEditor } from "./StructureEditor";
import { QuotesPanel } from "./QuotesPanel";
import { ImportPanel } from "./ImportPanel";
import { LibraryPage } from "./LibraryPage";

const SECTIONS = [
  { path: "", labelKey: "devis.sections.structure" },
  { path: "versions", labelKey: "devis.sections.versions" },
  { path: "import", labelKey: "devis.sections.import" },
];

/** Onglet « Devis » de la fiche chantier : structure chiffrée, versions de devis, import d'un métré ou devis dicté. */
function DevisTab({ project }: ProjectTabProps) {
  const base = `/app/chantiers/${project.id}/devis`;
  return (
    <div>
      <div className="scrollbar-none mb-5 flex gap-1.5 overflow-x-auto">
        {SECTIONS.map((s) => (
          <NavLink key={s.path} to={s.path ? `${base}/${s.path}` : base} end className={({ isActive }) => cn("whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium", isActive ? "bg-fg text-bg" : "bg-surface-2 text-muted hover:text-fg")}>
            {t(s.labelKey)}
          </NavLink>
        ))}
      </div>
      <Routes>
        <Route index element={<StructureEditor project={project} />} />
        <Route path="versions" element={<QuotesPanel project={project} />} />
        <Route path="import" element={<ImportPanel project={project} />} />
        <Route path="*" element={<Navigate to={base} replace />} />
      </Routes>
    </div>
  );
}

const devis: ModuleDef = {
  key: "devis",
  nav: [{ to: "/app/bibliotheque", labelKey: "devis.nav", icon: BookOpen, order: 30 }],
  routes: [{ path: "bibliotheque/*", element: <LibraryPage /> }],
  projectTabs: [{ key: "devis", labelKey: "devis.tab", component: DevisTab, order: 10 }],
  fr,
};
export default devis;
