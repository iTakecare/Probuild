import type { ModuleDef } from "@/modules/types";
import { fr } from "./fr";
import { Suivi } from "./Suivi";

const suivi: ModuleDef = {
  key: "suivi",
  projectTabs: [{ key: "suivi", labelKey: "suivi.tab", component: Suivi, order: 40 }],
  fr,
};
export default suivi;
