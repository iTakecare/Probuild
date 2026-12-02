import { Wallet } from "lucide-react";
import type { ModuleDef } from "@/modules/types";
import { ModulePlaceholder } from "@/components/ui";
import { fr } from "./fr";

const POINTS = ["view", "changeOrders", "invoices", "supplier", "compliance", "export"].map((k) => `finances.points.${k}`);
const Placeholder = () => <ModulePlaceholder titleKey="finances.title" points={POINTS} />;

const finances: ModuleDef = {
  key: "finances",
  nav: [{ to: "/app/finances", labelKey: "finances.nav", icon: Wallet, order: 60, roles: ["admin", "works_manager", "accountant"] }],
  routes: [{ path: "finances/*", element: <Placeholder /> }],
  projectTabs: [{ key: "finances", labelKey: "finances.tab", component: Placeholder, order: 50, roles: ["admin", "works_manager", "accountant"] }],
  fr,
};
export default finances;
