-- =============================================================================
-- BuildFlow v2 — 01 : SOCLE (entreprises, comptes, rôles internes, paramètres)
-- -----------------------------------------------------------------------------
-- Multi-entreprise dès le premier jour : chaque entreprise (entrepreneur général,
-- sous-traitant, bureau d'architecte…) a ses données, ses utilisateurs et ses
-- paramètres, cloisonnés des autres par RLS.
--
-- Règle d'accès (voir docs/MODULES.md) :
--   * les tables métier sont lues et écrites par le PERSONNEL INTERNE de
--     l'entreprise propriétaire (colonne org_id) ;
--   * les intervenants extérieurs d'un chantier (client, architecte, sous-traitant…)
--     et les ouvriers passent par des vues « portal_* » qui filtrent lignes ET
--     colonnes selon leur rôle, et par des fonctions dédiées ;
--   * les personnes sans compte passent par des fonctions « token_* » (seules
--     fonctions ouvertes au rôle anon).
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- Types
-- -----------------------------------------------------------------------------
do $$ begin
  create type public.org_kind as enum ('general', 'subcontractor', 'architect', 'engineering', 'client', 'other');
exception when duplicate_object then null; end $$;

-- Rôles internes d'une entreprise (cahier des charges § 2.2 et 2.7).
--   admin          : tout, dont facturation, marges, état financier
--   works_manager  : conducteur de travaux (planning, consultations, prix des sous-traitants, avenants)
--   site_manager   : chef de chantier (planning, suivi, photos, réserves ; pas la facturation)
--   accountant     : comptable (factures, paiements, exports ; le reste en lecture)
--   worker         : ouvrier (ses postes et le planning, sans les prix)
--   overlane       : compte technique lu par Overlane (vues overlane_* uniquement)
do $$ begin
  create type public.org_role as enum ('admin', 'works_manager', 'site_manager', 'accountant', 'worker', 'overlane');
exception when duplicate_object then null; end $$;

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- -----------------------------------------------------------------------------
-- Entreprises
-- -----------------------------------------------------------------------------
create table if not exists public.organizations (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  slug         text not null unique,
  short_name   text not null default '',
  kind         public.org_kind not null default 'general',
  legal_form   text not null default '',
  vat          text not null default '',
  address      text not null default '',
  postal_code  text not null default '',
  city         text not null default '',
  country      text not null default 'BE',
  phone        text not null default '',
  email        text not null default '',
  iban         text not null default '',
  bic          text not null default '',
  website      text not null default '',
  logo_path    text,
  locale       text not null default 'fr',
  currency     text not null default 'EUR',
  -- Réglages libres de l'entreprise : numérotation, mentions, prestataire Peppol, poids de la note des sous-traitants…
  settings     jsonb not null default '{}'::jsonb,
  is_demo      boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
drop trigger if exists organizations_updated on public.organizations;
create trigger organizations_updated before update on public.organizations for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Profils (un par compte)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text not null default '',
  full_name   text not null default '',
  phone       text not null default '',
  locale      text not null default 'fr',
  avatar_path text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
drop trigger if exists profiles_updated on public.profiles;
create trigger profiles_updated before update on public.profiles for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), coalesce(new.raw_user_meta_data->>'full_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- Appartenances : un rôle interne par personne et par entreprise
-- -----------------------------------------------------------------------------
create table if not exists public.memberships (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  org_id       uuid not null references public.organizations(id) on delete cascade,
  role         public.org_role not null,
  job_title    text not null default '',
  -- Coût horaire de la main-d'œuvre propre (§ 8.6), visible des administrateurs et du comptable seulement
  hourly_cost  numeric(10,2),
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  unique (user_id, org_id)
);
create index if not exists memberships_org_idx on public.memberships(org_id);

-- -----------------------------------------------------------------------------
-- Fonctions d'accès (security definer : lisent memberships sans dépendre de sa RLS)
-- -----------------------------------------------------------------------------
create or replace function public.is_service_context()
returns boolean language sql stable set search_path = public as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'role', '') = 'service_role'
      or current_user in ('supabase_admin', 'postgres', 'service_role');
$$;

create or replace function public.org_role_of(p_org uuid)
returns public.org_role language sql stable security definer set search_path = public as $$
  select m.role from public.memberships m where m.org_id = p_org and m.user_id = auth.uid() and m.active limit 1;
$$;
comment on function public.org_role_of(uuid) is 'Rôle interne de l''utilisateur courant dans l''entreprise, ou null.';

create or replace function public.user_orgs()
returns setof uuid language sql stable security definer set search_path = public as $$
  select m.org_id from public.memberships m where m.user_id = auth.uid() and m.active;
$$;

-- Membre de l'entreprise, compte technique compris.
create or replace function public.is_org_member(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.memberships m where m.org_id = p_org and m.user_id = auth.uid() and m.active);
$$;

-- Personnel interne « de bureau » : lit les tables métier. Ni l'ouvrier, ni le compte technique.
create or replace function public.is_org_staff(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.org_role_of(p_org) in ('admin', 'works_manager', 'site_manager', 'accountant');
$$;
comment on function public.is_org_staff(uuid) is 'Vrai pour administrateur, conducteur de travaux, chef de chantier et comptable de l''entreprise. Policy de lecture standard des tables à org_id.';

-- Écrit dans les tables de chantier : le comptable est en lecture seule hors finances.
create or replace function public.can_edit_org(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.org_role_of(p_org) in ('admin', 'works_manager', 'site_manager');
$$;

create or replace function public.is_org_admin(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.org_role_of(p_org) = 'admin';
$$;

-- Prix des sous-traitants, consultations, bons de commande, avenants chiffrés (§ 2.7).
create or replace function public.can_see_costs(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.org_role_of(p_org) in ('admin', 'works_manager', 'accountant');
$$;
create or replace function public.can_edit_costs(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.org_role_of(p_org) in ('admin', 'works_manager');
$$;

-- Factures, paiements, exports comptables.
create or replace function public.can_see_invoicing(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.org_role_of(p_org) in ('admin', 'accountant');
$$;

-- Deux comptes partagent au moins une entreprise (pour lire le profil d'un collègue).
create or replace function public.shares_org_with(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.memberships a join public.memberships b on b.org_id = a.org_id
    where a.user_id = auth.uid() and b.user_id = p_user and a.active and b.active
  );
$$;

-- -----------------------------------------------------------------------------
-- Outil de migration : policies standard d'une table à org_id.
--   p_read / p_write : nom d'une fonction public.<f>(uuid) appliquée à org_id.
-- Utilisable par toutes les migrations de modules (voir docs/MODULES.md).
-- -----------------------------------------------------------------------------
create or replace function public.bf_enable_rls(p_table text, p_read text default 'is_org_staff', p_write text default 'can_edit_org')
returns void language plpgsql as $$
begin
  execute format('alter table public.%I enable row level security', p_table);
  execute format('drop policy if exists %I on public.%I', p_table || '_select', p_table);
  execute format('drop policy if exists %I on public.%I', p_table || '_insert', p_table);
  execute format('drop policy if exists %I on public.%I', p_table || '_update', p_table);
  execute format('drop policy if exists %I on public.%I', p_table || '_delete', p_table);
  execute format('create policy %I on public.%I for select to authenticated using (public.%I(org_id))', p_table || '_select', p_table, p_read);
  execute format('create policy %I on public.%I for insert to authenticated with check (public.%I(org_id))', p_table || '_insert', p_table, p_write);
  execute format('create policy %I on public.%I for update to authenticated using (public.%I(org_id)) with check (public.%I(org_id))', p_table || '_update', p_table, p_write, p_write);
  execute format('create policy %I on public.%I for delete to authenticated using (public.%I(org_id))', p_table || '_delete', p_table, p_write);
end $$;
comment on function public.bf_enable_rls(text, text, text) is 'Active la RLS d''une table à org_id et pose les quatre policies standard (lecture p_read, écriture p_write).';

-- -----------------------------------------------------------------------------
-- RLS du socle
-- -----------------------------------------------------------------------------
alter table public.organizations enable row level security;
drop policy if exists organizations_select on public.organizations;
create policy organizations_select on public.organizations for select to authenticated using (public.is_org_member(id));
drop policy if exists organizations_update on public.organizations;
create policy organizations_update on public.organizations for update to authenticated using (public.is_org_admin(id)) with check (public.is_org_admin(id));

alter table public.profiles enable row level security;
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (id = auth.uid() or public.shares_org_with(id));
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

alter table public.memberships enable row level security;
drop policy if exists memberships_select on public.memberships;
create policy memberships_select on public.memberships for select to authenticated using (user_id = auth.uid() or public.is_org_staff(org_id));
drop policy if exists memberships_insert on public.memberships;
create policy memberships_insert on public.memberships for insert to authenticated with check (public.is_org_admin(org_id) and role <> 'overlane');
drop policy if exists memberships_update on public.memberships;
create policy memberships_update on public.memberships for update to authenticated using (public.is_org_admin(org_id)) with check (public.is_org_admin(org_id) and role <> 'overlane');
drop policy if exists memberships_delete on public.memberships;
create policy memberships_delete on public.memberships for delete to authenticated using (public.is_org_admin(org_id) and user_id <> auth.uid());

-- -----------------------------------------------------------------------------
-- Paramètres par pays, datés (§ 1.2) : TVA, autoliquidation, mentions légales,
-- documents obligatoires, facturation électronique. Lus par tous, écrits par migration.
-- -----------------------------------------------------------------------------
create table if not exists public.country_settings (
  country     text not null,
  key         text not null,
  valid_from  date not null default '2000-01-01',
  value       jsonb not null,
  note        text not null default '',
  primary key (country, key, valid_from)
);
alter table public.country_settings enable row level security;
drop policy if exists country_settings_select on public.country_settings;
create policy country_settings_select on public.country_settings for select to authenticated using (true);

insert into public.country_settings (country, key, value, note) values
  ('BE', 'vat_rates', '[{"rate":21,"label":"Taux normal"},{"rate":6,"label":"Rénovation d''un logement de plus de 10 ans (attestation du client)"},{"rate":12,"label":"Logement social"},{"rate":0,"label":"Autoliquidation ou exonération"}]', 'Taux de TVA proposés sur les devis et factures.'),
  ('BE', 'default_vat_rate', '21', ''),
  ('BE', 'reverse_charge', '{"enabled":true,"mention":"Autoliquidation. En l''absence de contestation par écrit, dans un délai d''un mois à compter de la réception de la facture, le client est présumé reconnaître qu''il est un assujetti tenu au dépôt de déclarations périodiques. Si cette condition n''est pas remplie, le client endossera, par rapport à cette condition, la responsabilité quant au paiement de la taxe, des intérêts et des amendes dus."}', 'Travaux immobiliers entre assujettis (AR n° 1, art. 20).'),
  ('BE', 'reduced_vat_attestation', '{"mention":"Taux de TVA : en l''absence de contestation par écrit, dans un délai d''un mois à compter de la réception de la facture, le client est présumé reconnaître que (1) les travaux sont effectués à un bâtiment d''habitation dont la première occupation a eu lieu au cours d''une année civile qui précède d''au moins dix ans la date de la première facture relative à ces travaux, (2) qu''après l''exécution de ces travaux, l''habitation est utilisée, soit exclusivement soit à titre principal comme logement privé et (3) que ces travaux sont fournis et facturés à un consommateur final."}', 'Mention du taux réduit de 6 %.'),
  ('BE', 'einvoicing', '{"network":"peppol","format":"UBL BIS 3.0","scheme":"0208","mandatory_b2b_from":"2026-01-01"}', 'Facturation électronique structurée entre assujettis.'),
  ('BE', 'subcontractor_documents', '["onss_30bis","fiscal_30bis","rc_pro","decennale","acces_profession","bce","vca"]', 'Documents proposés à l''acceptation d''une offre (§ 5.4).'),
  ('BE', 'payment_terms_days', '30', ''),
  ('BE', 'formats', '{"date":"dd/MM/yyyy","number":"fr-BE","currency":"EUR"}', '')
on conflict (country, key, valid_from) do nothing;

create or replace function public.country_setting(p_country text, p_key text, p_date date default current_date)
returns jsonb language sql stable set search_path = public as $$
  select value from public.country_settings
  where country = p_country and key = p_key and valid_from <= p_date
  order by valid_from desc limit 1;
$$;

-- -----------------------------------------------------------------------------
-- Métiers : liste commune (org_id null) complétée par chaque entreprise
-- -----------------------------------------------------------------------------
create table if not exists public.trades (
  id        uuid primary key default gen_random_uuid(),
  org_id    uuid references public.organizations(id) on delete cascade,
  key       text not null,
  label     text not null,
  position  integer not null default 0,
  unique nulls not distinct (org_id, key)
);
alter table public.trades enable row level security;
drop policy if exists trades_select on public.trades;
create policy trades_select on public.trades for select to authenticated using (org_id is null or public.is_org_member(org_id));
drop policy if exists trades_write on public.trades;
create policy trades_write on public.trades for all to authenticated using (org_id is not null and public.can_edit_org(org_id)) with check (org_id is not null and public.can_edit_org(org_id));

insert into public.trades (org_id, key, label, position) values
  (null, 'demolition', 'Démolition', 10),
  (null, 'installation', 'Installation de chantier', 20),
  (null, 'gros_oeuvre', 'Gros œuvre', 30),
  (null, 'maconnerie', 'Maçonnerie', 40),
  (null, 'charpente', 'Charpente', 50),
  (null, 'toiture', 'Toiture', 60),
  (null, 'chassis', 'Châssis et menuiseries extérieures', 70),
  (null, 'isolation', 'Isolation', 80),
  (null, 'electricite', 'Électricité', 90),
  (null, 'sanitaire', 'Sanitaire', 100),
  (null, 'chauffage', 'Chauffage', 110),
  (null, 'ventilation', 'Ventilation', 120),
  (null, 'photovoltaique', 'Photovoltaïque', 130),
  (null, 'pompe_chaleur', 'Pompes à chaleur', 140),
  (null, 'plafonnage', 'Plafonnage', 150),
  (null, 'chape', 'Chapes', 160),
  (null, 'carrelage', 'Carrelage', 170),
  (null, 'menuiserie', 'Menuiserie intérieure', 180),
  (null, 'cuisine', 'Cuisine', 190),
  (null, 'peinture', 'Peinture et finitions', 200),
  (null, 'sols', 'Revêtements de sol', 210),
  (null, 'facade', 'Façade', 220),
  (null, 'abords', 'Abords et terrassements', 230),
  (null, 'nettoyage', 'Nettoyage', 240)
on conflict (org_id, key) do nothing;

-- -----------------------------------------------------------------------------
-- Carnet de l'entreprise : sous-traitants, clients, architectes, fournisseurs
-- -----------------------------------------------------------------------------
do $$ begin
  create type public.partner_kind as enum ('subcontractor', 'client', 'architect', 'engineering', 'supplier', 'coordinator', 'agent', 'other');
exception when duplicate_object then null; end $$;

create table if not exists public.partners (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizations(id) on delete cascade,
  kind           public.partner_kind not null,
  is_company     boolean not null default true,
  name           text not null,
  contact_name   text not null default '',
  vat            text not null default '',
  email          text not null default '',
  phone          text not null default '',
  address        text not null default '',
  postal_code    text not null default '',
  city           text not null default '',
  country        text not null default 'BE',
  iban           text not null default '',
  peppol_id      text not null default '',
  -- Sous-traitant « entreprise générale » : apparaît dans chaque métier coché (§ 4.1)
  is_general     boolean not null default false,
  -- L'entreprise du partenaire, s'il a son propre espace BuildFlow
  linked_org_id  uuid references public.organizations(id) on delete set null,
  -- pending : inscription spontanée à valider (§ 10.6)
  status         text not null default 'active' check (status in ('active', 'pending', 'archived')),
  notes          text not null default '',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists partners_org_idx on public.partners(org_id, kind);
drop trigger if exists partners_updated on public.partners;
create trigger partners_updated before update on public.partners for each row execute function public.set_updated_at();
select public.bf_enable_rls('partners');

create table if not exists public.partner_trades (
  partner_id uuid not null references public.partners(id) on delete cascade,
  trade_id   uuid not null references public.trades(id) on delete cascade,
  org_id     uuid not null references public.organizations(id) on delete cascade,
  primary key (partner_id, trade_id)
);
select public.bf_enable_rls('partner_trades');

-- -----------------------------------------------------------------------------
-- Journal d'audit (§ 1.4 : chaque prix, date, avenant ou validation est horodaté et attribué)
-- -----------------------------------------------------------------------------
create table if not exists public.audit_log (
  id           bigint generated always as identity primary key,
  org_id       uuid not null references public.organizations(id) on delete cascade,
  project_id   uuid,
  actor_id     uuid,
  actor_kind   text not null default 'user' check (actor_kind in ('user', 'agent', 'token', 'system')),
  actor_label  text not null default '',
  action       text not null,
  target_type  text not null,
  target_id    uuid,
  before       jsonb,
  after        jsonb,
  created_at   timestamptz not null default now()
);
create index if not exists audit_log_target_idx on public.audit_log(target_type, target_id);
create index if not exists audit_log_project_idx on public.audit_log(project_id, created_at desc);
alter table public.audit_log enable row level security;
drop policy if exists audit_log_select on public.audit_log;
create policy audit_log_select on public.audit_log for select to authenticated using (public.is_org_staff(org_id));
-- Écriture : uniquement par audit() (security definer). Aucune modification ni suppression.

create or replace function public.audit(p_org uuid, p_project uuid, p_action text, p_target_type text, p_target_id uuid, p_before jsonb default null, p_after jsonb default null, p_actor_kind text default 'user', p_actor_label text default '')
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_log (org_id, project_id, actor_id, actor_kind, actor_label, action, target_type, target_id, before, after)
  values (p_org, p_project, auth.uid(), p_actor_kind, p_actor_label, p_action, p_target_type, p_target_id, p_before, p_after);
end $$;
comment on function public.audit(uuid, uuid, text, text, uuid, jsonb, jsonb, text, text) is 'Écrit une ligne du journal d''audit. À appeler depuis les fonctions et triggers des modules pour chaque prix, date, avenant et validation.';

-- Trigger générique : journalise insert/update/delete d'une table à org_id (et project_id si la colonne existe).
create or replace function public.audit_row()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_row jsonb := to_jsonb(coalesce(new, old));
begin
  insert into public.audit_log (org_id, project_id, actor_id, actor_kind, action, target_type, target_id, before, after)
  values ((v_row->>'org_id')::uuid, nullif(v_row->>'project_id', '')::uuid, auth.uid(),
          case when auth.uid() is null then 'system' else 'user' end,
          lower(tg_op), tg_table_name, (v_row->>'id')::uuid,
          case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;
comment on function public.audit_row() is 'Trigger after insert/update/delete : create trigger x after insert or update or delete on public.<table> for each row execute function public.audit_row();';
