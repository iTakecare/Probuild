import { BookOpen } from "lucide-react";
import type { ModuleDef } from "@/modules/types";
import { ModulePlaceholder } from "@/components/ui";
import { fr } from "./fr";

const POINTS = ["structure", "library", "priceClasses", "import", "versions", "cctb"].map((k) => `devis.points.${k}`);

/** Onglet « Devis » de la fiche chantier (page d'attente : à remplacer par l'éditeur de devis). */
function DevisTab() {
  return <ModulePlaceholder titleKey="devis.title" points={POINTS} />;
}

/** Page « Bibliothèque » (page d'attente). */
function LibraryPage() {
  return <ModulePlaceholder titleKey="devis.libraryTitle" points={POINTS} />;
}

const devis: ModuleDef = {
  key: "devis",
  nav: [{ to: "/app/bibliotheque", labelKey: "devis.nav", icon: BookOpen, order: 30 }],
  routes: [{ path: "bibliotheque/*", element: <LibraryPage /> }],
  projectTabs: [{ key: "devis", labelKey: "devis.tab", component: DevisTab, order: 10 }],
  fr,
};
export default devis;
