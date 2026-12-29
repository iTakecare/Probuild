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
    version: "2.12.0",
    date: "2026-12-29",
    title: "Devis : dicté depuis vos notes de visite, ou repris d'un PDF",
    items: [
      "Dans un chantier, « Devis » puis « Importer ou dicter » : dictez ou tapez vos notes de visite (pièces, travaux, dimensions, matériaux). L'assistant en fait des postes rangés par lot, que vous contrôlez ligne par ligne. Rien n'entre dans le devis avant « Créer les postes ».",
      "Chaque ligne dit d'où vient son prix : votre bibliothèque de prix d'abord ; à défaut, une estimation de l'assistant, marquée « à vérifier », qui n'entre dans le devis que si vous la retenez ou la corrigez (sinon le poste est créé sans prix) ; sinon « à chiffrer ». Un compteur en tête d'aperçu donne le nombre de lignes de chaque sorte.",
      "Les quantités viennent de ce que vous dites : une dimension absente laisse la quantité vide, et une quantité calculée par l'assistant est signalée. Les postes que vos notes ne citent pas mais que les travaux appellent (protection des sols, évacuation, nettoyage…) arrivent à part, décochés.",
      "Le brouillon se corrige en une phrase, dictée ou tapée (« passe la faïence à 1,20 m et ajoute la peinture du plafond »), ou ligne par ligne avec le crayon : libellé, lot, quantité, unité, prix, description.",
      "Un devis en PDF se dépose tel quel : ses postes sont lus avec leur lot, leur unité, leur quantité et leur prix, sans colonnes à désigner, même quand le tableau n'a pas d'en-tête complet et que les libellés tiennent sur plusieurs lignes. Les quantités et les prix arrondis à l'affichage sont retrouvés d'après le total de chaque ligne : le devis importé fait le montant du document.",
      "Dans un métré Excel ou collé, la colonne « Total » est reconnue et sert au même contrôle ; une ligne dont quantité × prix ne donne pas le total du document est signalée.",
    ],
  },
  {
    version: "2.11.0",
    date: "2026-12-08",
    title: "Un chantier se supprime",
    items: [
      "Dans la liste des chantiers, la corbeille au bout de chaque ligne supprime le chantier ; le même bouton se trouve dans son aperçu, à côté de « Modifier ». La suppression est réservée aux administrateurs de l'entreprise.",
      "Avant de confirmer, la fenêtre montre ce que le chantier contient (lots, postes, devis, appels d'offres, documents, fichiers…) et demande de taper son nom : la suppression est définitive et emporte tout ce contenu.",
      "Un chantier qui porte une facture émise, ou une facture reçue validée pour paiement, ne se supprime pas : ces pièces font partie de la comptabilité. La fenêtre propose alors de le passer en « Annulé ».",
      "Les factures reçues pas encore validées ne sont pas supprimées avec le chantier : elles repassent « à attribuer ». Un chantier lié à un bien de Loge quitte la fiche du bien dans les dix minutes.",
    ],
  },
  {
    version: "2.10.0",
    date: "2026-12-04",
    title: "Appels d'offres : la présentation des travaux se dicte",
    items: [
      "Sous « Présentation des travaux », le bouton « Dicter » enregistre votre message (trois minutes au plus). Il est transcrit en à peu près la durée du message, puis mis au propre : phrases complètes, sans hésitations, avec tout ce que vous avez dit et rien de plus. Le texte arrive dans le champ, où vous le corrigez librement avant d'enregistrer.",
      "Un message déjà enregistré ailleurs (note vocale d'un téléphone, par exemple) s'importe par « Importer un enregistrement ».",
      "Chaque message d'origine est gardé avec l'appel d'offres : dans ses réglages, vous pouvez le réécouter, relire sa transcription mot pour mot et reprendre son texte.",
      "L'enregistrement est transcrit sur notre serveur et n'en sort pas ; seule la transcription écrite passe par l'assistant de rédaction. Si celui-ci ne répond pas, vous recevez la transcription telle quelle.",
    ],
  },
  {
    version: "2.9.0",
    date: "2026-12-04",
    title: "Devis par emplacement, bibliothèque sans doublons, attribution qui s'annule",
    items: [
      "Bibliothèque : l'import d'une liste de prix n'ajoute que les postes qui n'y sont pas encore. Un poste est reconnu à son code, ou à son libellé, son unité et sa catégorie (majuscules, accents et espaces ne comptent pas). La fenêtre d'import dit combien de lignes sont déjà connues, et propose, sans jamais le faire d'office, de reporter les prix qui ont changé. Les doublons déjà présents sont signalés en haut de la bibliothèque.",
      "Devis : les lots portent les noms de la bibliothèque. Dans l'en-tête de chaque lot, la liste « Bibliothèque » donne au lot le nom d'une de vos catégories ; sur un chantier vide, un bouton crée d'un coup un lot par catégorie. La liste « Métier », à côté, sert seulement à proposer les sous-traitants à consulter : elle ne renomme pas le lot.",
      "Devis : chaque poste a son emplacement (« ch2 », « WC »). Depuis la bibliothèque, un même poste se prend plusieurs fois, une ligne par emplacement avec sa quantité ; dans le tableau, l'emplacement se tape à côté du libellé, et dupliquer une ligne prépare le même poste pour un autre emplacement. L'emplacement s'affiche partout après le libellé : devis imprimé, appels d'offres, suivi, factures.",
      "Devis : la quantité peut se détailler par un métré, dans la fiche du poste. Chaque ligne multiplie un nombre par les dimensions remplies (longueur, largeur, hauteur), les baies se déduisent par une ligne « en moins », et le total devient la quantité.",
      "Consultations : en attribuant un lot, vous pouvez prévenir le sous-traitant retenu par e-mail, et son message de confirmation reste disponible dans la fiche de l'appel d'offres. Il entre d'office dans l'équipe du chantier, sur le lot attribué.",
      "Consultations : une attribution s'annule. La consultation est rouverte, les offres reçues redeviennent en lice, vous pouvez consulter d'autres entreprises puis attribuer à nouveau. Le bon de commande est annulé, le coût budgété d'avant revient et le sous-traitant quitte l'équipe du chantier s'il y était entré par cette attribution.",
    ],
  },
  {
    version: "2.8.1",
    date: "2026-12-04",
    title: "Fiche du chantier : la fin contractuelle devient une case à cocher",
    items: [
      "Tous les contrats ne fixent pas une date de fin. Dans la fiche d'un chantier, « Fin contractuelle » est maintenant une case : décochée, aucune date n'est demandée ni affichée ; cochée, le champ de date apparaît.",
      "Un chantier qui a déjà une fin contractuelle garde sa case cochée et sa date. Décocher la case retire la date : le planning ne compte alors plus de retard par rapport au contrat.",
      "Une fiche de chantier commencée avant une mise à jour de BuildFlow reste proposée à la reprise.",
    ],
  },
  {
    version: "2.8.0",
    date: "2026-12-04",
    title: "Un nouveau client encodé directement depuis la fiche du chantier",
    items: [
      "Fiche d'un chantier (création et modification) : à côté de la liste « Client », le bouton « Nouveau » ouvre une fenêtre pour encoder le client sans quitter la fiche. Il est créé dans le Carnet et choisi tout de suite pour le chantier ; ce que vous aviez déjà saisi dans la fiche du chantier reste en place.",
      "Mêmes aides que dans le Carnet : pour une entreprise, le numéro de TVA suffit, BuildFlow retrouve le nom, l'adresse et les coordonnées. Pour un particulier, décochez « Entreprise » et encodez son nom.",
      "Si le numéro de TVA est déjà dans le Carnet, BuildFlow le signale et propose de choisir la fiche existante plutôt que d'en créer une seconde.",
    ],
  },
  {
    version: "2.7.0",
    date: "2026-12-04",
    title: "Une saisie commencée ne se perd plus, dans toutes les fenêtres et tous les formulaires",
    items: [
      "Partout où l'on encode : ce que vous tapez dans une fenêtre ou un formulaire est gardé sur l'appareil au fil de la frappe. Si la page est réactualisée, si le navigateur se ferme ou si vous fermez la fenêtre par la croix, BuildFlow vous le dit à la réouverture : « Une saisie non enregistrée a été retrouvée », avec « Reprendre » pour la remettre dans les champs ou « Ignorer » pour l'oublier.",
      "Cela vaut pour une nouvelle fiche comme pour une fiche existante : la saisie retrouvée n'est proposée que sur la fiche où elle a été tapée, et rien n'est enregistré tant que vous n'avez pas cliqué sur le bouton d'enregistrement.",
      "Les boutons « Annuler » et d'enregistrement d'une fenêtre oublient la saisie gardée ; la croix la garde. Les formulaires de page sont couverts aussi : nouveau chantier, réglages de l'entreprise, message et validation du portail, offre de prix d'un sous-traitant.",
      "Avant de quitter ou de réactualiser une page où une saisie n'est pas enregistrée, le navigateur demande confirmation.",
      "Ce qui n'est jamais gardé : les mots de passe et les fichiers joints (à rechoisir). Les saisies gardées sont propres à votre compte et à l'appareil, effacées à la déconnexion et après sept jours.",
      "Correction : en choisissant une fiche du Carnet dans une fenêtre (équipe du chantier, par exemple), son téléphone se recopie bien dans le champ.",
    ],
  },
  {
    version: "2.6.0",
    date: "2026-12-04",
    title: "Carnet : la fiche se remplit depuis le numéro de TVA, et une fiche commencée ne se perd plus",
    items: [
      "Carnet : encodez le numéro de TVA d'une société, BuildFlow va chercher le reste. Pour un numéro belge, il lit la Banque-Carrefour des Entreprises : dénomination avec la forme légale (SRL, SA…), adresse du siège, et le téléphone et l'e-mail quand la BCE les connaît. Pour un autre pays de l'Union, il lit le registre TVA européen (nom et adresse).",
      "Sur une nouvelle fiche, les champs encore vides se remplissent tout seuls ; ce que vous avez déjà saisi n'est pas touché. Sur une fiche existante, rien ne change sans le lien « Reprendre ces données dans la fiche ».",
      "Le numéro de TVA passe en tête de la fiche. BuildFlow signale un numéro inconnu de la BCE et une entreprise arrêtée.",
      "Fiche en cours : une nouvelle fiche commencée est gardée sur l'appareil tant qu'elle n'est pas enregistrée. Après une page réactualisée ou une fenêtre fermée, le Carnet propose « Reprendre la fiche » ou de l'abandonner.",
      "Dans toutes les fenêtres de BuildFlow : dès que vous avez saisi quelque chose, un clic à côté ou la touche Échap ne ferme plus la fenêtre. Elle se ferme par la croix ou par ses boutons.",
    ],
  },
  {
    version: "2.5.0",
    date: "2026-12-04",
    title: "Le client est-il inscrit sur Peppol ? BuildFlow le vérifie sur le réseau",
    items: [
      "Carnet : sous l'identifiant Peppol d'une société, BuildFlow interroge l'annuaire du réseau Peppol et dit ce qu'il y trouve. « Inscrit sur Peppol : reçoit les factures électroniques », avec le nom de son point d'accès, ou « Introuvable sur Peppol » : dans ce cas la facture électronique ne lui parviendrait pas.",
      "La vérification porte sur l'identifiant saisi ou, si le champ est vide, sur celui déduit du numéro de TVA. Elle se fait toute seule dès que le numéro est complet.",
      "Facture électronique : la même vérification s'affiche pour le client de la facture, avant de la préparer pour Peppol.",
      "Un client introuvable peut s'inscrire plus tard : le lien « Revérifier » relance la recherche. Si le réseau ne répond pas, BuildFlow l'indique au lieu de conclure.",
    ],
  },
  {
    version: "2.4.0",
    date: "2026-12-04",
    title: "Téléphones et numéros de compte toujours écrits de la même façon, identifiant Peppol déduit de la TVA",
    items: [
      "Téléphone : devant le numéro, une liste des pays avec drapeau, nom et indicatif (Belgique, France, Pays-Bas, Luxembourg et Allemagne en tête). Vous tapez le numéro comme vous voulez, « 0471/30.97.31 » ou « 0032 471 30 97 31 » : il est gardé et affiché « +32 471 30 97 31 ». Un indicatif tapé ou collé, « +33 6… », choisit le pays tout seul.",
      "Numéro de compte : l'IBAN passe en majuscules, par groupes de quatre (« BE57 0689 4552 7735 »), quelle que soit la saisie. Un numéro qui ne passe pas le contrôle d'un IBAN est signalé, sans bloquer l'enregistrement.",
      "Cette écriture vaut dans le Carnet, l'équipe d'un chantier et les coordonnées de l'entreprise, ainsi que sur les devis, les rapports et les factures imprimés. Les numéros déjà encodés s'affichent au bon format ; ils sont réécrits ainsi dès qu'une fiche est enregistrée.",
      "Carnet, identifiant Peppol : pour une société, laissez le champ vide. BuildFlow le déduit du numéro de TVA (pour une société belge, 0208 suivi du numéro d'entreprise) et l'affiche sous le champ. Il ne reste à le saisir que si le client a une autre adresse Peppol.",
    ],
  },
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
