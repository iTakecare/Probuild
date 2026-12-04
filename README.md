# BuildFlow

Gestion de chantier pour entreprises générales, de la première visite à la réception : devis, consultation des
sous-traitants, planning, suivi, finances, documents et échanges avec le client. BuildFlow est l'application
« Construction » de l'écosystème Overlane (voie B de `Overlane/docs/ECOSYSTEME.md`).

En ligne : <https://buildflow.vibecodestudio.io> — API : `https://buildflow.vibecodestudio.io/api/`.

La version 1 (Next.js, données dans le navigateur) reste dans la branche `v1` et l'étiquette `v1-final`.

## État

Le **socle** est en place : connexion, entreprises et rôles, chantiers, intervenants par chantier, carnet, paramètres,
schéma de données complet, vues pour Overlane et Loge. Les **modules** (Devis, Consultations, Planning, Suivi, Finances,
Documents, Échanges) ont leur route, leur entrée de menu, leur onglet et leur modèle de données ; leurs écrans arrivent
un à un. Conventions : [docs/MODULES.md](docs/MODULES.md).

Hors périmètre de cette version : mode hors ligne, application mobile native, agent WhatsApp, réception de factures par Peppol, WinAuditor. L'envoi Peppol passe par Overlane (Billit ou Recommand relié dans ses Intégrations).

## Technique

- Vite, React 18, TypeScript strict, Tailwind, React Query, `supabase-js`.
- Supabase auto-hébergé (Postgres 15, GoTrue, PostgREST, Storage, Kong), Docker Compose derrière Traefik.
- Une seule couche de données : l'API. L'entreprise de démonstration vient de `supabase/seed.sql`.
- Textes dans `src/i18n/fr.ts` (socle) et `src/modules/<module>/fr.ts` ; règles du pays dans la table `country_settings`.

```
src/
  app/          coquille, connexion, entreprise courante, pages du socle (chantiers, carnet, paramètres)
  components/   composants partagés (ui.tsx)
  domain/       types du socle
  i18n/         traductions du socle
  lib/          client Supabase, aides de requête, formats
  modules/      un dossier par module, un point d'entrée index.tsx chacun, registry.ts qui les rassemble
supabase/
  migrations/   schéma, numéroté par domaine
  seed.sql      entreprise de démonstration (rejouable)
deploy/         frontend (Dockerfile, nginx, deploy.sh, push.sh) et deploy/supabase (stack, scripts)
```

## Développer

```bash
npm install
cp .env.example .env.local   # puis y mettre la clé publique (voir /opt/buildflow-v2/deploy/.env sur le VPS)
npm run dev                  # http://localhost:8082
npm run build                # TypeScript + construction
npm run check:i18n           # clés de traduction manquantes
```

## Modèle d'accès

- `organizations` et `memberships` : rôles internes `admin`, `works_manager`, `site_manager`, `accountant`, `worker`, plus le rôle technique `overlane`.
- `project_members` : rôles **par chantier** (client, architecte, sous-traitant…). Un sous-traitant a un niveau de visibilité
  (1 anonyme, 2 nommé, 3 contact). Un intervenant est une fiche du carnet, un compte, ou une entreprise entière (`member_org_id`).
- RLS partout. Le personnel de bureau lit les tables ; les intervenants extérieurs lisent les vues `portal_*` ; les personnes
  sans compte passent par des liens à jeton (`access_tokens`, fonctions `token_*`).

## Déployer

Il n'y a **pas de déploiement par GitHub** : pousser sur `main` ne met rien en ligne. Deux scripts, lancés depuis ce poste :

```bash
bash deploy/push-supabase.sh          # stack Supabase : migrations manquantes, droits, redémarrage de l'API
bash deploy/push-supabase.sh --seed   # idem, puis recharge l'entreprise de démonstration (n'écrase rien)
bash deploy/push.sh                   # frontend : envoi des sources, construction et remplacement sans coupure
```

Sur le VPS :

| Quoi | Où |
| --- | --- |
| Frontend | `/opt/buildflow-v2` (projet Compose `buildflow-v2`, conteneur `buildflow-frontend`) |
| Stack Supabase | `/opt/buildflow-supabase` (projet `buildflow-supabase`, conteneurs `buildflow-db`, `-auth`, `-rest`, `-storage`, `-meta`, `-studio`, `-kong`) |
| Secrets | `/opt/buildflow-supabase/.env`, générés sur le serveur par `gen-env.sh`, jamais affichés ni versionnés |
| Clé publique du frontend | `/opt/buildflow-v2/deploy/.env` (écrit par `gen-env.sh`) |
| Sauvegardes | `/opt/backups/buildflow`, chaque nuit à 03:45 UTC (`backup.sh`, ligne de cron marquée `# buildflow-backup`) |

Aucun port n'est ouvert sur l'hôte : Traefik (réseau `deploy_internal`) route `/api/` vers Kong (routeur `buildflow2-api`)
et le reste vers le frontend (routeur `buildflow2-frontend`).

Avant une migration qui modifie des données réelles : `ssh … "bash /opt/buildflow-supabase/backup.sh"`.

### E-mails

```bash
# Sur le VPS, dans /opt/buildflow-supabase : pose la clé Resend dans le coffre de la base et le SMTP du serveur
# d'authentification (lien de connexion par e-mail). La clé est reprise du coffre d'Overlane s'il est sur le même serveur.
bash configure-email.sh
EMAIL_FROM_ADDRESS=no-reply@mondomaine.be bash configure-email.sh   # autre expéditeur, une fois le domaine validé chez Resend
```

Tant qu'aucun domaine BuildFlow n'est validé chez Resend, l'expéditeur est `no-reply@overlane.pro` (« <Entreprise> via BuildFlow »).

### Assistant vocal

Un message dicté (ou un enregistrement importé) devient un texte clair ; l'original est gardé avec sa transcription.
Premier usage : la présentation des travaux d'un appel d'offres.

- **Service** : `deploy/supabase/voice/server.mjs` (conteneur `buildflow-voice`, Node 24 sans dépendance, route Kong
  `/voice/v1/`). Il transmet le jeton de l'utilisateur au stockage et à PostgREST : la RLS décide seule des droits.
- **Transcription** : le Whisper auto-hébergé d'OnJob (`onjob-whisper`, réseau Docker `onjob_internal`) ; l'audio ne
  quitte pas le serveur. Compter à peu près la durée du message. Autre adresse : `WHISPER_URL` dans `.env`.
- **Mise au propre** : passerelle IA de Vibecode Studio, application `buildflow` (plafond mensuel réglé dans la console
  du studio), jeton `AI_GATEWAY_TOKEN` dans `/opt/buildflow-supabase/.env`. Sans jeton, ou plafond atteint, le texte
  rendu est la transcription brute.
- **Données** : table `voice_notes`, fichiers dans le bucket `chantiers`, dossier `voix` (compris dans la sauvegarde).

### Comptes

Les comptes se créent sur le VPS, dans `/opt/buildflow-supabase` ; les mots de passe ne s'affichent jamais, ils sont
écrits dans un fichier lisible par root seulement.

```bash
# Nouvelle entreprise, son administrateur et son compte technique Overlane → /root/buildflow-<slug>-acces.txt
ORG_NAME="Entreprise SRL" EMAIL="gerant@entreprise.be" FULL_NAME="Prénom Nom" bash create-org.sh

# Accès à l'entreprise de démonstration → /root/buildflow-demo-<e-mail>-acces.txt
EMAIL="prospect@societe.be" FULL_NAME="Prénom Nom" bash create-demo-access.sh
EMAIL="prospect@societe.be" REVOKE=1 bash create-demo-access.sh   # retrait
```

### Revenir à la version 1

La version 1 est arrêtée, pas supprimée (conteneur `buildflow-app-1`, image et `/opt/buildflow` intacts). Pour la remettre en ligne :

```bash
docker stop buildflow-frontend
docker update --restart=unless-stopped buildflow-app-1 && docker start buildflow-app-1
```

Et pour revenir à la version 2 :

```bash
docker update --restart=no buildflow-app-1 && docker stop buildflow-app-1
docker start buildflow-frontend
```

L'API de la version 2 (`/api/`) reste joignable dans les deux cas.

## Overlane et Loge

- Un compte technique par entreprise (rôle `overlane`), créé par `create-org.sh`. Il lit par l'API, avec sa session :
  `overlane_companies`, `overlane_kpis`, `overlane_alerts`, `overlane_tasks`, `overlane_contacts` et `loge_works`.
  `company_id` est l'identifiant de l'entreprise (`organizations.id`).
- Indicateurs : `build.sites_active`, `build.sites_late`, `build.backlog`, `build.margin`, `build.change_orders_pending`,
  `build.invoiced_month`, `build.open_points`, `build.cash_forecast_90d`.
- Loge lit `loge_works` (coût des travaux des chantiers liés à un bien : `loge_org_slug`, `loge_property_id`) et crée une
  demande de travaux par la fonction `loge_create_request(...)`, qui ouvre un chantier au statut « Demande ».
