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
