import type { ModuleDef } from "@/modules/types";
import { ModulePlaceholder } from "@/components/ui";
import { fr } from "./fr";

const POINTS = ["photos", "plans", "annotations", "rights", "handover"].map((k) => `documents.points.${k}`);
const Placeholder = () => <ModulePlaceholder titleKey="documents.title" points={POINTS} />;

const documents: ModuleDef = {
  key: "documents",
  projectTabs: [{ key: "documents", labelKey: "documents.tab", component: Placeholder, order: 60 }],
  fr,
};
export default documents;
