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
    version: "2.3.0",
    date: "2026-12-04",
    title: "Apparence claire ou sombre, fichier d'exemple pour la liste de prix",
    items: [
      "Apparence : BuildFlow s'affiche en clair ou en sombre. Par défaut il suit le réglage de votre appareil (automatique) ; les trois boutons en bas du menu, ou Paramètres → Apparence, forcent le clair ou le sombre. Le choix est gardé sur l'appareil.",
      "Bibliothèque de postes : un bouton « Fichier d'exemple » télécharge une liste de prix modèle à ouvrir dans Excel, à remplir puis à importer. Les colonnes lues sont rappelées sous les boutons : Code, Libellé (obligatoire), Unité, Prix unitaire, Catégorie, Descriptif.",
    ],
  },
  {
    version: "2.2.1",
    date: "2026-12-02",
    title: "Facture électronique : l'envoi Peppol passe par Overlane",
    items: [
      "Finances → Comptabilité et Peppol : le point d'accès (Billit ou Recommand) se relie depuis les Intégrations d'Overlane. Une fois relié, les factures « prêtes à transmettre » partent d'elles-mêmes et leur état (transmise, remise au client, envoi refusé avec son motif) s'inscrit sur la facture.",
    ],
  },
  {
    version: "2.2.0",
    date: "2026-12-02",
    title: "E-mails, pointage par QR code, sans réseau, facture électronique",
    items: [
      "E-mails : BuildFlow envoie lui-même les invitations, les demandes de prix aux sous-traitants, les demandes de validation, les avis d'offre non retenue et les relances de facture, au nom de votre entreprise. Un bouton « Envoyer par e-mail » apparaît à côté de « Copier » ; les réponses arrivent dans votre messagerie, et le journal des envois se lit dans Paramètres. Les notifications partent aussi par e-mail, et le lien de connexion par e-mail de la page d'accueil fonctionne.",
      "Pointage par QR code : chaque chantier a son QR code à imprimer et à afficher sur place. On le scanne avec l'appareil photo du téléphone pour noter son arrivée et son départ, avec ou sans compte. Le bureau voit la feuille de présence du jour, corrige une ligne (la correction est tracée) et exporte en CSV.",
      "Sans réseau : l'application s'installe sur l'écran d'accueil du téléphone. Sans connexion, elle s'ouvre, les écrans déjà consultés se relisent, et un pointage ou une note de journal saisis sur place partent d'eux-mêmes au retour du réseau. Les autres saisies, les photos et les fichiers demandent encore le réseau.",
      "Facture électronique : chaque facture émise a son fichier UBL au format Peppol, contrôlé avant téléchargement (le contrôle dit en clair ce qui manque). La facture peut être placée dans la file « prête à transmettre » ; l'envoi sur le réseau Peppol demande un point d'accès agréé, à choisir dans Finances → Comptabilité et Peppol.",
      "Export comptable : par période, un récapitulatif et les écritures en CSV, un dossier de factures UBL à déposer dans WinAuditor, et des fichiers WinBooks à faire valider par votre comptable. Journaux, comptes et codes TVA se règlent par entreprise.",
      "Présences : le coût horaire d'une ligne vient de la fiche de la personne et ne peut plus être choisi par celle qui pointe.",
    ],
  },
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
