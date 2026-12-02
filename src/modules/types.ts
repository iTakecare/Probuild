/**
 * Contrat d'un module (docs/MODULES.md). Chaque module vit dans src/modules/<module>/ et expose, par son index.tsx,
 * un ModuleDef : ses routes, ses entrées de navigation, ses onglets de fiche chantier et ses traductions.
 * Le routeur, la navigation et la fiche chantier lisent src/modules/registry.ts : un module n'a jamais à les modifier.
 */
import type { ComponentType, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { Dict } from "@/i18n";
import type { OrgRole, Project } from "@/domain/types";

export interface NavEntry {
  /** Chemin absolu, sous /app */
  to: string;
  /** Clé de traduction du libellé */
  labelKey: string;
  icon: LucideIcon;
  /** Ordre dans le menu (socle : tableau de bord 10, chantiers 20, carnet 80, paramètres 90) */
  order: number;
  /** Rôles internes qui voient l'entrée (tous les rôles de bureau si absent) */
  roles?: OrgRole[];
}

export interface ModuleRoute {
  /** Chemin relatif à /app (routes) ou absolu sans « / » initial (publicRoutes). Suffixe /* permis pour des sous-routes. */
  path: string;
  element: ReactNode;
}

export interface ProjectTabProps {
  project: Project;
}

export interface ProjectTab {
  /** Segment d'URL : /app/chantiers/<id>/<key>. Le composant est monté sur <key>/* et peut avoir ses sous-routes. */
  key: string;
  labelKey: string;
  component: ComponentType<ProjectTabProps>;
  /** Ordre parmi les onglets (socle : aperçu 0, équipe 90) */
  order: number;
  roles?: OrgRole[];
  /** Masqué sur un chantier « simple », sauf si le chantier l'active (projects.modules[<moduleKey>] = true) */
  fullOnly?: boolean;
}

export interface ModuleDef {
  /** Identifiant du module = nom du dossier = espace de noms des traductions */
  key: string;
  nav?: NavEntry[];
  /** Pages sous /app, dans la coquille */
  routes?: ModuleRoute[];
  /** Onglets de la fiche chantier */
  projectTabs?: ProjectTab[];
  /** Pages hors coquille, sans compte obligatoire (liens à jeton, espace des intervenants) */
  publicRoutes?: ModuleRoute[];
  /** Traductions françaises du module (src/modules/<module>/fr.ts) */
  fr: Dict;
}
