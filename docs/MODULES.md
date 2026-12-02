# Écrire un module de BuildFlow

Le socle fournit la connexion, la coquille, les chantiers, le carnet, les rôles et **tout le schéma de données**.
Un module remplit sa page d'attente. Il travaille dans **ses** fichiers et ne touche ni au routeur, ni à la navigation,
ni aux fichiers d'un autre module.

## Où écrire

| Module | Dossier | Onglet de fiche chantier | Page de menu | Tables (déjà créées) |
| --- | --- | --- | --- | --- |
| Devis | `src/modules/devis/` | `devis` | `/app/bibliotheque` | `library_items`, `lots`, `items`, `quotes`, `quote_imports` |
| Consultations | `src/modules/consultations/` | `consultations` | `/app/consultations` | `tenders`, `tender_*`, `purchase_orders`, `purchase_order_items`, `clauses`, `interface_tasks`, `partner_documents`, `document_requirements` |
| Planning | `src/modules/planning/` | `planning` | `/app/planning` | `phases`, `schedule_tasks`, `schedule_dependencies`, `schedule_changes`, `schedule_templates`, `partner_unavailabilities` |
| Suivi | `src/modules/suivi/` | `suivi` | — | `journal_entries`, `progress_statements`, `progress_lines`, `reserves`, `receptions`, `checklist_templates`, `checklist_runs`, `attendance` |
| Finances | `src/modules/finances/` | `finances` | `/app/finances` | `change_orders`, `invoices`, `invoice_lines`, `payments`, `supplier_invoices`, `material_orders`, `peppol_transmissions`, `finance_settings`, `accounting_exports`, vue `project_financials` |
| Documents | `src/modules/documents/` | `documents` | — | `documents`, `plans`, `plan_versions`, `plan_annotations`, `handover_items`, bucket `chantiers` |
| Portail | `src/modules/portail/` | `echanges` | `/p/:token`, `/espace` (hors coquille) | `messages`, `validation_requests`, `validation_responses`, `meeting_minutes`, `finish_choices`, `finish_options`, `notifications`, `tasks`, `partner_ratings`, `access_tokens`, vues `portal_*` |

Chaque dossier a un **point d'entrée**, `index.tsx`, qui exporte un `ModuleDef` (`src/modules/types.ts`) :
`nav` (entrées de menu), `routes` (pages sous `/app`), `projectTabs` (onglets de la fiche chantier, montés sur
`/app/chantiers/<id>/<clé>/*` et qui reçoivent `{ project }`), `publicRoutes` (pages sans coquille) et `fr` (traductions).
`src/modules/registry.ts` les rassemble ; les sept modules y sont déjà. **Pour livrer un écran, on remplace le composant
d'attente dans `index.tsx`**, rien d'autre.

Fichiers conseillés dans un module : `index.tsx` (entrée), `fr.ts` (textes), `api.ts` (requêtes), `types.ts` (types des
tables du module), puis ses composants.

## Accès aux données

- Une seule couche : l'API Supabase (`src/lib/supabase.ts`). Pas de mode démonstration local, pas de `localStorage` pour des données.
- Requêtes avec React Query dans `src/modules/<module>/api.ts`, en s'aidant de `run()` (`src/lib/db.ts`) qui rend les données ou lève une erreur.
  Clés de cache : `[table, portée…]`, par exemple `["tenders", projectId]`. Après une écriture, invalider la clé.
- Requêtes du socle réutilisables (`src/app/api.ts`) : `useProject`, `useLots`, `useItems`, `usePartners`, `usePartnerTrades`, `useTrades`,
  `useProjectMembers`, `useProjectMemberLots`, `usePriceRegions`, `usePriceWorkTypes`, `useCountrySetting`, `useOrgUsers`, `useOpenTasks`.
- Entreprise et droits : `useCurrentOrg()` et `useOrg()` (`src/app/org.tsx`) donnent `role`, `canEdit`, `canSeeCosts`, `canEditCosts`,
  `canSeeInvoicing`. Ces drapeaux ne servent qu'à l'affichage : **la base (RLS) reste seule juge**.
- Colonnes en `snake_case` comme dans la base, sans couche de conversion. Les montants `numeric` arrivent parfois en chaîne : `Number(x)`.
- `org_id` d'une table de chantier est rempli par la base à partir de `project_id` (trigger `bf_fill_org`) : inutile de l'envoyer.
- Fichiers : `uploadFile(orgId, projectId, dossier, fichier)` puis `fileUrl(chemin)` (`src/lib/db.ts`), bucket privé `chantiers`,
  chemin `<org_id>/<project_id ou _org>/<dossier>/<fichier>`.

### Qui lit quoi

| Qui | Par où | Remarque |
| --- | --- | --- |
| Personnel de bureau de l'entreprise (administrateur, conducteur, chef de chantier, comptable) | les **tables** | policies sur `org_id` ; prix des sous-traitants : `can_see_costs` ; factures : `can_see_invoicing` |
| Intervenant d'un chantier avec un compte (client, architecte, sous-traitant…) et ouvrier | les **vues `portal_*`** | lignes et colonnes filtrées par rôle ; jamais les tables |
| Personne sans compte | des **fonctions `token_*`** | `security definer`, qui commencent par `resolve_access_token(jeton, usage)` |
| Overlane et Loge | les vues `overlane_*`, `loge_works`, la fonction `loge_create_request` | compte technique de rôle `overlane` |

Règles qui en découlent pour un module :

- un écran destiné à un intervenant extérieur lit une vue `portal_*` (en créer une si elle manque, `with (security_barrier = true)`,
  filtrée avec `my_project_role()`, `is_project_member()`, `my_lot_ids()`, `sees_sale_prices()`) ;
- une action par lien personnel est une fonction `token_<module>_<action>(p_token text, …)`. Le lien se crée avec
  `create_access_token(p_org, p_purpose, p_project, p_target_type, p_target_id, p_partner, p_member, p_days)`, qui rend le jeton **une seule fois**.
  L'écran s'inscrit dans `ACTIONS` de `src/modules/portail/TokenPage.tsx`, sous la valeur de `purpose` ;
- le prix de vente n'est jamais montré à un sous-traitant, le prix d'un sous-traitant jamais à un autre ni au client (§ 2.4, 4.3) ;
- toute action sur un prix, une date, un avenant ou une validation laisse une trace : trigger `audit_row()` sur la table, ou appel de `audit(...)`
  depuis une fonction `security definer` (jamais depuis l'application : `audit` est fermée à l'API).

### Écrire une fonction sans ouvrir de brèche

Trois pièges rencontrés et corrigés dans le socle (migrations `2026120201910*` à `…019300`) ; un module ne les réintroduit pas :

1. **Un droit inconnu vaut NULL, et `if not (NULL)` ne lève rien.** Dans une fonction plpgsql, toujours
   `if not coalesce(public.can_edit_org(p_org), false) then raise exception 'Accès refusé' using errcode = '42501'; end if;`.
   Les fonctions de droit du socle (`is_org_staff`, `can_edit_org`, `can_see_costs`, `is_project_member`…) rendent vrai ou faux, jamais NULL.
2. **Dans une fonction `security definer`, `current_user` est le propriétaire**, pas l'appelant. On identifie l'appelant par `auth.uid()`
   et les fonctions de droit ; le contexte de service par `is_service_context()`.
3. **Toute fonction de `public` est appelable par l'API** par un compte connecté (`setup.sh` repose ce droit à chaque installation).
   Une fonction `security definer` qui prend un `p_org` ou un `p_project` **vérifie donc elle-même** le droit de l'appelant.
   Une fonction qui ne doit servir qu'à d'autres fonctions ou à des triggers porte un commentaire commençant par `[interne]` :
   `setup.sh` la ferme aux comptes connectés. Attention : une fonction appelée **par une vue** s'exécute avec les droits de celui qui lit
   la vue ; elle ne peut pas être `[interne]`, elle se protège par son propre contrôle.
4. **Une adresse e-mail n'est prouvée que si quelqu'un l'a prouvée.** Un compte créé par un lien d'invitation remis de la main à la main
   (`bf_create_account`) porte `app_metadata.email_unverified = true` (migration `…099600`) : son titulaire ne peut pas retirer cette marque.
   Tout ce qui apparie par adresse (le pont Loge ↔ BuildFlow d'Overlane) ignore ces comptes. Ne jamais donner un droit à « l'adresse X »
   sans vérifier cette marque.

Après chaque migration qui touche aux droits : se connecter avec un compte d'une **autre** entreprise et vérifier qu'il ne lit ni n'écrit rien.

## Migrations

- Dossier `supabase/migrations/`. Nom : `AAAAMMJJHHMMSS_<module>_<objet>.sql`. Le socle a pris `20261202010000` à `20261202019000`.
- Un numéro de tranche par module, pour ne jamais se marcher dessus :

  | Module | Préfixe |
  | --- | --- |
  | devis | `2026120302…` |
  | consultations | `2026120303…` |
  | planning | `2026120304…` |
  | suivi | `2026120305…` |
  | finances | `2026120306…` |
  | documents | `2026120307…` |
  | portail | `2026120308…` |
  | intégrations (Overlane, Loge) | `2026120309…` |

  Exemple : `20261203030100_consultations_comparatif.sql`.
- Une migration est **rejouable** (`create … if not exists`, `create or replace`, `drop policy if exists`) et s'exécute en une transaction.
- Une migration appliquée ne se modifie plus : on en écrit une nouvelle.
- Nouvelle table de chantier : colonnes `org_id` et `project_id`, puis `select public.bf_project_table('ma_table');`
  (RLS, quatre policies, `org_id` rempli d'office, index). Lecture ou écriture réservées : `bf_project_table('ma_table', 'can_see_costs', 'can_edit_costs')`.
  Table d'entreprise sans chantier : `select public.bf_enable_rls('ma_table');`.
- Les droits (`grant`) sont reposés par `setup.sh` à chaque installation : `anon` n'obtient que les fonctions nommées `token_…`.
- Appliquer : `bash deploy/push-supabase.sh` (applique ce qui manque, relance l'API). Vérifier ensuite l'écran en ligne.

## Traductions

- Aucun texte d'interface en dur : `t("espace.cle")` (`src/i18n/index.ts`), paramètres entre accolades : `t("devis.count", { n: 3 })`.
- **Un fichier par module** : `src/modules/<module>/fr.ts`, enregistré sous l'espace de noms du module (`devis.*`, `planning.*`…).
  Pour ajouter une clé sans conflit, on l'ajoute dans le fichier de **son** module, jamais dans `src/i18n/fr.ts` (socle) ni dans celui d'un voisin.
- Les textes communs existent déjà : `common.*` (Enregistrer, Annuler…), `roles.*`, `projects.statuses.*`, `partners.kinds.*`.
- `npm run check:i18n` signale toute clé écrite en dur qui manque.
- Montants, nombres et dates : `fmtEur`, `fmtNum`, `fmtPct`, `fmtDate`, `fmtDateTime` (`src/lib/format.ts`).
- TVA, autoliquidation, mentions légales, documents des sous-traitants, facturation électronique : table `country_settings`,
  lue par `useCountrySetting(pays, clé)` ou la fonction SQL `country_setting(pays, clé, date)`. Rien de belge dans le code.

## Composants partagés

`src/components/ui.tsx` : `PageHeader`, `Card`, `Stat`, `Badge`, `EmptyState`, `Spinner`, `ErrorNote`, `Modal`, `Field`, `TabBar`, `tabClass`.
Classes globales (`src/index.css`) : `.card`, `.btn-primary`, `.btn-accent`, `.btn-outline`, `.btn-ghost`, `.input`, `.eyebrow`, `.num`.
Un composant utile à deux modules va dans `src/components/` ; propre à un module, il reste dans son dossier.

## Envoyer un e-mail

BuildFlow envoie par Resend, depuis la base : fonction `send_email(p_org, p_to, p_subject, p_body, p_project, p_kind, p_action_url, p_action_label, p_to_name)`,
réservée au bureau de l'entreprise, qui rend `{ id, status, error }` et laisse une ligne dans `email_outbox` (journal visible dans Paramètres).
Dans un écran : `<SendEmailButton draft={{ orgId, projectId, to, subject, body, actionUrl?, actionLabel?, kind }} />` (`src/components/email.tsx`).
Le bouton ne s'affiche que si le serveur sait envoyer (`email_configured()`) et s'il y a une adresse : **gardez toujours « copier » à côté**.

- Expéditeur fixe (« <Entreprise> via BuildFlow »), réponse vers l'auteur ; le texte est échappé dans un gabarit fixe.
- `actionUrl` ne peut pointer que vers l'application (lien `/p/<jeton>`, fiche chantier…), sinon la base refuse.
- Plafonds : 300 e-mails par entreprise et par jour, 60 par personne et par heure.
- Depuis une fonction `security definer` qui a vérifié l'appelant, `bf_notify(...)` écrit la notification **et** l'envoie par e-mail.
- La clé vit dans le coffre de la base (`deploy/supabase/configure-email.sh`) ; elle n'est lisible par aucun compte.

## Hors connexion

L'application s'installe et s'ouvre sans réseau (`src/lib/offline/`). Trois règles, pas de synchronisation générale :

- **Lecture** : les écrans déjà consultés restent lisibles. Les lectures React Query réussies sont copiées sur l'appareil, liées au compte,
  effacées à la déconnexion et à chaque nouvelle version. Rien à faire dans un module, sauf exclure une lecture qui ne doit pas rester
  sur l'appareil (liste dans `persist.ts`). Le service worker ne garde jamais une réponse de `/api`.
- **Écriture** : hors connexion, une modification ordinaire attend le réseau, page ouverte. Seuls deux gestes de chantier sont gardés
  sur l'appareil et renvoyés plus tard : le pointage et la note de journal (`src/modules/suivi/offline.ts`).
- **Ajouter un geste gardé** : `registerOutboxHandler(type, envoi)` puis `enqueue({ id, kind, userId, label, payload })`
  (`outbox.ts`). L'`id` est créé sur l'appareil et **le serveur doit le reconnaître** (clé primaire ou colonne unique) : un renvoi ne crée
  jamais de doublon. `OutboxRefused` pour un refus définitif (l'élément reste visible, marqué refusé) ; toute autre erreur = on réessaiera.
  Un élément saisi sous un compte ne part que sous ce compte.

`useOnline()` (`net.ts`) dit si une requête a une chance d'aboutir ; l'indicateur « Hors connexion · en attente d'envoi » est global.
Le service worker (`sw.template.js`, émis en `/sw.js` par la construction) sert la page depuis le réseau d'abord : après un déploiement,
une personne en ligne reçoit toujours la nouvelle version. `deploy/nginx.conf` interdit la mise en cache de `/sw.js` et `/index.html`.

## Avant de pousser

1. `npm run build` passe (TypeScript strict, variables inutilisées refusées) et `npm run check:i18n` aussi.
2. Les migrations du module sont appliquées (`bash deploy/push-supabase.sh`) et l'écran est vérifié en ligne (`bash deploy/push.sh`).
3. Une livraison visible : version dans `package.json` et entrée dans `src/data/changelog.ts`.
4. Message de commit en français, « Thème : description ».

## Hors périmètre de cette version

À ne pas commencer, et à dire tel quel si on vous le demande :

- la **synchronisation hors ligne générale** (seuls le pointage et la note de journal partent d'une file ; voir « Hors connexion ») ;
- l'**application mobile native** (l'application web s'installe sur l'écran d'accueil) ;
- l'**agent WhatsApp** (il faut un compte WhatsApp Business et un numéro dédié) ;
- l'**envoi Peppol** ne se fait pas d'ici : BuildFlow prépare le fichier UBL et la file « prête à transmettre », Overlane transmet par le point d'accès de l'entreprise (Billit ou Recommand, relié dans ses Intégrations) et inscrit le résultat par `finances_peppol_result` (contrat en tête de `src/modules/finances/peppol.ts`, envoi décrit dans `docs/CONNECTEURS.md` d'Overlane). La réception de factures par Peppol n'existe pas ;
- un **import d'écritures WinAuditor** : l'éditeur n'en publie pas le format ; on lui remet des factures UBL.
