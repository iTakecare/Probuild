import { CalendarRange } from "lucide-react";
import type { ModuleDef } from "@/modules/types";
import { ModulePlaceholder } from "@/components/ui";
import { fr } from "./fr";

const POINTS = ["gantt", "phases", "confirm", "slip", "multi", "unavailable"].map((k) => `planning.points.${k}`);
const Placeholder = () => <ModulePlaceholder titleKey="planning.title" points={POINTS} />;

const planning: ModuleDef = {
  key: "planning",
  nav: [{ to: "/app/planning", labelKey: "planning.nav", icon: CalendarRange, order: 50, roles: ["admin", "works_manager", "site_manager"] }],
  routes: [{ path: "planning/*", element: <Placeholder /> }],
  projectTabs: [{ key: "planning", labelKey: "planning.tab", component: Placeholder, order: 30, fullOnly: true }],
  fr,
};
export default planning;
