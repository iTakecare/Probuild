import type { Dict } from "@/i18n";

/** Textes du module Portail (espace de noms « portail ») : liens à jeton, espace des intervenants, échanges. */
export const fr: Dict = {
  tab: "Échanges",
  title: "Échanges, validations et espace client",
  spaceTitle: "Espace des intervenants",
  linkTitle: "Lien personnel",
  linkInvalid: "Ce lien n'est plus valable. Demandez-en un nouveau à l'entreprise qui vous l'a envoyé.",
  linkOpens: "Ce lien ouvre une action sur le chantier « {project} » de {organization}.",
  linkPending: "L'écran de cette action arrive avec le module correspondant.",
  myProjects: "Mes chantiers",
  noProjects: "Aucun chantier ne vous est ouvert pour l'instant.",
  role: "Votre rôle : {role}",
  signOut: "Se déconnecter",
  points: {
    messages: "Messagerie par chantier et par lot ; chaque message reste attaché au chantier, horodaté et attribué.",
    validations: "Choix soumis à validation : options, impact sur le prix et le délai, réponses horodatées, refus motivé.",
    client: "Espace client : photos, planning par étapes, questions, choix des finitions, factures et paiements.",
    token: "Liens personnels pour les intervenants sans compte : remettre prix, confirmer une date, déposer un document, signer un PV.",
    minutes: "PV de réunion : chaque action devient une tâche assignée, avec échéance.",
    rating: "Évaluation interne des sous-traitants.",
  },
};
