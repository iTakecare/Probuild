import type { Dict } from "@/i18n";

/** Textes du module Devis (espace de noms « devis »). */
export const fr: Dict = {
  nav: "Bibliothèque",
  tab: "Devis",
  title: "Devis et structure du chantier",
  libraryTitle: "Bibliothèque de postes",
  points: {
    structure: "Structure chantier → lots → postes → sous-postes, avec code, unité, quantité, prix et métier.",
    library: "Bibliothèque de l'entreprise : libellés, unités, cahiers des charges types et prix maîtrisés.",
    priceClasses: "Classes de prix : coefficient région × type de chantier, majorations d'accès et d'urgence, forfait minimum.",
    import: "Import d'un métré ou d'un cahier des charges d'architecte (Excel, PDF), avec correspondance vers la bibliothèque.",
    versions: "Devis numérotés et versionnés, envoyés en détail complet ou regroupés par lot.",
    cctb: "Nomenclature CCTB en option.",
  },
};
