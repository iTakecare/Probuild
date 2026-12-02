import type { Dict } from "@/i18n";

/** Textes du module Planning (espace de noms « planning »). */
export const fr: Dict = {
  nav: "Planning",
  tab: "Planning",
  title: "Planning et agenda",
  points: {
    gantt: "Gantt avec dépendances, temps d'attente et jalons ; modèles de planning par type de chantier.",
    phases: "Vue par étapes pour le client, tenue à jour d'après le planning détaillé.",
    confirm: "Confirmation de venue par les sous-traitants à J-n, alerte si elle manque.",
    slip: "Glissement d'une tâche : impact calculé sur les tâches qui en dépendent et sur la date de fin, puis validation.",
    multi: "Vue multi-chantiers : charge de chaque sous-traitant, alerte s'il est prévu à deux endroits.",
    unavailable: "Indisponibilités déclarées par le sous-traitant, anonymes.",
  },
};
