import type { ModuleDef } from "@/modules/types";
import { ModulePlaceholder } from "@/components/ui";
import { fr } from "./fr";

const POINTS = ["journal", "progress", "reserves", "receptions", "checklists", "attendance"].map((k) => `suivi.points.${k}`);
const Placeholder = () => <ModulePlaceholder titleKey="suivi.title" points={POINTS} />;

const suivi: ModuleDef = {
  key: "suivi",
  projectTabs: [{ key: "suivi", labelKey: "suivi.tab", component: Placeholder, order: 40 }],
  fr,
};
export default suivi;
