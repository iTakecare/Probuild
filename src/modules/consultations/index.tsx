import { Send } from "lucide-react";
import type { ModuleDef } from "@/modules/types";
import { ModulePlaceholder } from "@/components/ui";
import { fr } from "./fr";

const POINTS = ["select", "same", "link", "deadline", "qa", "compare", "award"].map((k) => `consultations.points.${k}`);
const Placeholder = () => <ModulePlaceholder titleKey="consultations.title" points={POINTS} />;

const consultations: ModuleDef = {
  key: "consultations",
  nav: [{ to: "/app/consultations", labelKey: "consultations.nav", icon: Send, order: 40, roles: ["admin", "works_manager", "accountant"] }],
  routes: [{ path: "consultations/*", element: <Placeholder /> }],
  projectTabs: [{ key: "consultations", labelKey: "consultations.tab", component: Placeholder, order: 20, roles: ["admin", "works_manager", "accountant"], fullOnly: true }],
  fr,
};
export default consultations;
