import type { ModuleDef } from "@/modules/types";
import { fr } from "./fr";
import { Suivi } from "./Suivi";
import { PunchPage } from "./PunchPage";
// Déclare ce que le module sait garder sans réseau (pointage, note de journal) : à charger avec l'application.
import "./offline";

const suivi: ModuleDef = {
  key: "suivi",
  projectTabs: [{ key: "suivi", labelKey: "suivi.tab", component: Suivi, order: 40 }],
  // Page ouverte par le QR code de pointage du chantier, avec ou sans compte.
  publicRoutes: [{ path: "pointage/:token", element: <PunchPage /> }],
  fr,
};
export default suivi;
