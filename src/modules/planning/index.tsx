import { CalendarRange } from "lucide-react";
import type { ModuleDef } from "@/modules/types";
import { fr } from "./fr";
import { OrgPlanning } from "./OrgPlanning";
import { ProjectPlanning } from "./ProjectPlanning";

const planning: ModuleDef = {
  key: "planning",
  nav: [{ to: "/app/planning", labelKey: "planning.nav", icon: CalendarRange, order: 50, roles: ["admin", "works_manager", "site_manager"] }],
  routes: [{ path: "planning/*", element: <OrgPlanning /> }],
  projectTabs: [{ key: "planning", labelKey: "planning.tab", component: ProjectPlanning, order: 30, fullOnly: true }],
  fr,
};
export default planning;
