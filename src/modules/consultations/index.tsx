import { Send } from "lucide-react";
import type { ModuleDef } from "@/modules/types";
import { ACTIONS } from "@/modules/portail/TokenPage";
import { fr } from "./fr";
import { ProjectTab } from "./ProjectTab";
import { OrgPage } from "./OrgPage";
import { OfferPage } from "./OfferPage";

// Lien personnel d'un consulté (/p/<jeton>, usage « tender_offer ») : l'écran de remise de prix sans compte.
ACTIONS["tender_offer"] = OfferPage;

const ROLES: NonNullable<ModuleDef["nav"]>[number]["roles"] = ["admin", "works_manager", "accountant"];

const consultations: ModuleDef = {
  key: "consultations",
  nav: [{ to: "/app/consultations", labelKey: "consultations.nav", icon: Send, order: 40, roles: ROLES }],
  routes: [{ path: "consultations/*", element: <OrgPage /> }],
  projectTabs: [{ key: "consultations", labelKey: "consultations.tab", component: ProjectTab, order: 20, roles: ROLES, fullOnly: true }],
  fr,
};
export default consultations;
