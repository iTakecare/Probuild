/**
 * Registre des modules : le seul endroit où le socle connaît les modules.
 * Ajouter un module = créer son dossier avec index.tsx (ModuleDef) et l'ajouter à la liste ci-dessous.
 * Les sept modules prévus y sont déjà : un fork de module n'a pas à toucher ce fichier.
 */
import { registerDictionary, registerTranslations } from "@/i18n";
import { fr } from "@/i18n/fr";
import type { ModuleDef, NavEntry, ModuleRoute, ProjectTab } from "@/modules/types";
import devis from "@/modules/devis";
import consultations from "@/modules/consultations";
import planning from "@/modules/planning";
import suivi from "@/modules/suivi";
import finances from "@/modules/finances";
import documents from "@/modules/documents";
import portail from "@/modules/portail";

export const modules: ModuleDef[] = [devis, consultations, planning, suivi, finances, documents, portail];

registerDictionary("fr", fr);
for (const m of modules) registerTranslations("fr", m.key, m.fr);

export const moduleNav: NavEntry[] = modules.flatMap((m) => m.nav ?? []);
export const moduleRoutes: ModuleRoute[] = modules.flatMap((m) => m.routes ?? []);
export const modulePublicRoutes: ModuleRoute[] = modules.flatMap((m) => m.publicRoutes ?? []);
export const moduleProjectTabs: (ProjectTab & { moduleKey: string })[] = modules
  .flatMap((m) => (m.projectTabs ?? []).map((tab) => ({ ...tab, moduleKey: m.key })))
  .sort((a, b) => a.order - b.order);
