/**
 * Journal des versions, affiché dans « Nouveautés ». Une entrée par version publiée, la plus récente en premier.
 * La version courante est celle de package.json (__APP_VERSION__). Règle : une livraison visible = version + entrée ici.
 * Les textes du journal sont du contenu rédigé, pas des libellés d'interface : ils restent ici, en français.
 */
export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  items: string[];
}

export const changelog: ChangelogEntry[] = [
  {
    version: "2.1.0",
    date: "2026-12-02",
    title: "Les modules arrivent : du devis à la réception",
    items: [
      "Devis : la structure du chantier se chiffre comme un tableur (lots, postes, sous-postes, options, marge, TVA 6 ou 21 %), avec une bibliothèque de postes et des classes de prix par région et type de chantier. Chaque devis est une version figée à l'envoi, comparable à la précédente, imprimable et, une fois accepté, devient le budget du chantier. Un métré Excel, CSV ou PDF s'importe avec contrôle des lignes.",
      "Consultations : lancez un appel d'offres par lot, recevez les prix des sous-traitants par un simple lien sans compte, comparez les offres poste par poste, attribuez en créant le bon de commande, et suivez clauses, interfaces et documents obligatoires.",
      "Planning : Gantt par lots et étapes avec dépendances, décalages recalculés en cascade et journalisés avec motif et validation, confirmations de venue, indisponibilités et charge des sous-traitants, modèles de planning.",
      "Suivi : journal de chantier avec photos, états d'avancement par poste, réserves de la détection à la levée, réceptions provisoire et définitive avec PV imprimable, check-lists bloquantes et présences.",
      "Finances : marge de chaque chantier et de chaque lot, avenants jusqu'à leur validation, acompte, situations et solde avec numérotation continue, TVA 6 / 21 % ou autoliquidation, paiements et relances. Factures des sous-traitants contrôlées contre le bon de commande avec alerte art. 30bis, trésorerie à 90 jours, export comptable.",
      "Documents : documents du chantier par dossier avec visibilité par rôle, plans versionnés avec points numérotés et liste de ceux qui les ont ouverts, dossier de fin de chantier avec complétude et export.",
      "Échanges et espace des intervenants : messages par fil, validations formelles (compte ou lien personnel signé), PV dont les actions deviennent des tâches, choix des finitions, notifications. Un collaborateur ou un intervenant s'invite par un lien personnel.",
      "Lien avec Loge : à la création d'un chantier, le bien se choisit dans la liste de votre parc ; une demande de travaux encodée dans Loge arrive ici comme chantier déjà lié au bien, et le coût du chantier se lit dans la fiche du bien.",
      "Ce qui n'est pas encore là : l'envoi automatique d'e-mails (les liens et les messages se copient ou s'ouvrent dans votre messagerie), l'envoi Peppol et l'export vers le logiciel comptable, l'application hors connexion.",
    ],
  },
  {
    version: "2.0.0",
    date: "2026-12-02",
    title: "BuildFlow repart sur un nouveau socle",
    items: [
      "Une base de données unique, hébergée sur notre serveur : plus de données enfermées dans le navigateur.",
      "Plusieurs entreprises dès le départ, chacune avec ses utilisateurs et leurs rôles internes.",
      "Des rôles par chantier : client, architecte, sous-traitant (trois niveaux de visibilité), coordinateur, bureau d'études…",
      "Chantiers : liste, création, fiche avec aperçu et intervenants, classes de prix par région et type de chantier.",
      "Carnet des clients, sous-traitants, architectes et fournisseurs, classés par métier.",
      "Les modules Devis, Consultations, Planning, Suivi, Finances, Documents et Échanges ont leur place réservée et leur modèle de données ; leurs écrans arrivent un à un.",
      "Indicateurs et alertes lisibles par Overlane ; coût des travaux lisible par Loge pour les chantiers liés à un bien.",
    ],
  },
];
