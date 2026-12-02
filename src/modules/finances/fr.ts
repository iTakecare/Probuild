import type { Dict } from "@/i18n";

/** Textes du module Finances (espace de noms « finances »). */
export const fr: Dict = {
  nav: "Finances",
  tab: "Finances",
  title: "Gestion financière du chantier",
  points: {
    view: "Vue financière : prix de vente, coûts engagés (sous-traitants, matériaux, main-d'œuvre), marge prévue et réelle.",
    changeOrders: "Avenants : demande, chiffrage, validation par le gestionnaire, accord du client ou de l'architecte en option.",
    invoices: "Facturation du client par postes clôturés ou par avancement, TVA 6 % ou 21 %, mentions légales du pays.",
    supplier: "Factures des sous-traitants : attribution au chantier, contrôle face au bon de commande et à l'avancement.",
    compliance: "Contrôle de l'article 30bis avant chaque paiement, autoliquidation vérifiée.",
    export: "Export pour le comptable ; Peppol et WinAuditor à brancher.",
  },
};
