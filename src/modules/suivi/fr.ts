import type { Dict } from "@/i18n";

/** Textes du module Suivi de chantier (espace de noms « suivi »). */
export const fr: Dict = {
  tab: "Suivi",
  title: "Suivi d'exécution, réserves et réceptions",
  points: {
    journal: "Journal de chantier alimenté par tous, validé par un chef de chantier ou un administrateur.",
    progress: "Avancement déclaré poste par poste, validé puis contrôlé : la base de la facturation.",
    reserves: "Réserves avec photo, assignation à un sous-traitant, délai, correction et levée validée.",
    receptions: "Réceptions par lot, par poste ou par état d'avancement, PV signés dans l'outil.",
    checklists: "Check-lists par métier et photos obligatoires avant chaque étape clé.",
    attendance: "Présences : pointage d'arrivée et de départ par QR code du chantier.",
  },
};
