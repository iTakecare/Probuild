-- =============================================================================
-- BuildFlow v2 — 02 : CHANTIERS (classes de prix, chantiers, rôles par chantier,
-- liens à jeton, structure lots → postes → sous-postes, bibliothèque)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Classes de prix (§ 3.4, 3.7) : région × type de chantier, coefficients multipliés
-- -----------------------------------------------------------------------------
create table if not exists public.price_regions (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations(id) on delete cascade,
  name         text not null,
  coefficient  numeric(6,3) not null default 1.000,
  position     integer not null default 0,
  unique (org_id, name)
);
select public.bf_enable_rls('price_regions', 'is_org_staff', 'can_edit_costs');

create table if not exists public.price_work_types (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations(id) on delete cascade,
  name         text not null,
  coefficient  numeric(6,3) not null default 1.000,
  position     integer not null default 0,
  unique (org_id, name)
);
select public.bf_enable_rls('price_work_types', 'is_org_staff', 'can_edit_costs');

-- Valeurs de départ du cahier des charges (§ 3.7), à recaler sur les devis réels.
create or replace function public.seed_org_defaults(p_org uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.price_regions (org_id, name, coefficient, position) values
    (p_org, 'Hainaut', 1.00, 10), (p_org, 'Namur', 1.03, 20), (p_org, 'Liège', 1.03, 30),
    (p_org, 'Brabant wallon', 1.10, 40), (p_org, 'Bruxelles', 1.15, 50)
  on conflict (org_id, name) do nothing;
  insert into public.price_work_types (org_id, name, coefficient, position) values
    (p_org, 'Construction neuve', 1.00, 10), (p_org, 'Rénovation', 1.10, 20)
  on conflict (org_id, name) do nothing;
end $$;
comment on function public.seed_org_defaults(uuid) is 'Classes de prix de départ d''une nouvelle entreprise (appelée par create-org.sh et le seed ; les modules peuvent l''étendre par une fonction seed_org_<module>).';

-- -----------------------------------------------------------------------------
-- Chantiers
-- -----------------------------------------------------------------------------
do $$ begin
  create type public.project_status as enum ('lead', 'quote', 'planned', 'active', 'paused', 'reception', 'closed', 'cancelled');
exception when duplicate_object then null; end $$;

create table if not exists public.projects (
  id                     uuid primary key default gen_random_uuid(),
  org_id                 uuid not null references public.organizations(id) on delete cascade,
  code                   text not null default '',
  name                   text not null,
  description            text not null default '',
  status                 public.project_status not null default 'lead',
  -- simple : petit chantier (devis court, ni planning détaillé ni consultation) ; full : tous les modules (§ 1.7)
  detail_level           text not null default 'full' check (detail_level in ('simple', 'full')),
  -- modules activés sur ce chantier : {"consultations":true,"planning":true,…} ; clé absente = activé en « full »
  modules                jsonb not null default '{}'::jsonb,
  client_partner_id      uuid references public.partners(id) on delete set null,
  address                text not null default '',
  postal_code            text not null default '',
  city                   text not null default '',
  country                text not null default 'BE',
  latitude               numeric(9,6),
  longitude              numeric(9,6),
  -- Classe de prix (§ 3.4) et majorations (§ 3.7)
  region_id              uuid references public.price_regions(id) on delete set null,
  work_type_id           uuid references public.price_work_types(id) on delete set null,
  surcharge_access_pct   numeric(5,2) not null default 0,
  surcharge_urgency_pct  numeric(5,2) not null default 0,
  minimum_fee            numeric(12,2) not null default 0,
  -- Gestionnaire du chantier : valide avenants, dates, levées de réserve (§ 8.2, 9.3)
  manager_user_id        uuid references auth.users(id) on delete set null,
  start_date             date,
  planned_end_date       date,
  contractual_end_date   date,
  actual_end_date        date,
  -- Délai de confirmation de venue demandé aux sous-traitants, en jours avant la tâche (§ 6.2)
  confirm_delay_days     integer not null default 7,
  -- Délai de réponse par défaut des choix soumis à validation, en jours ouvrés (§ 2.7)
  validation_delay_days  integer not null default 5,
  default_vat_rate       numeric(5,2) not null default 21,
  reverse_charge         boolean not null default false,
  -- Lien Immobilier ↔ Construction (§ 11.2) : bien du parc géré dans Loge
  loge_org_slug          text,
  loge_property_id       text,
  loge_property_label    text,
  -- Origine : manual, loge_request (demande envoyée depuis la fiche d'un bien)
  source                 text not null default 'manual',
  external_ref           text,
  created_by             uuid references auth.users(id) on delete set null,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index if not exists projects_org_idx on public.projects(org_id, status);
create index if not exists projects_loge_idx on public.projects(loge_org_slug, loge_property_id) where loge_property_id is not null;
drop trigger if exists projects_updated on public.projects;
create trigger projects_updated before update on public.projects for each row execute function public.set_updated_at();
select public.bf_enable_rls('projects');
drop trigger if exists projects_audit on public.projects;
create trigger projects_audit after insert or update or delete on public.projects for each row execute function public.audit_row();

-- Toute table de chantier porte project_id ET org_id. org_id est toujours repris du chantier :
-- un client ne peut pas écrire une ligne chez une autre entreprise.
create or replace function public.bf_fill_org()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  if new.project_id is not null then
    select org_id into v_org from public.projects where id = new.project_id;
    if v_org is null then raise exception 'Chantier inconnu'; end if;
    new.org_id := v_org;
  end if;
  return new;
end $$;
comment on function public.bf_fill_org() is 'Trigger before insert or update : org_id repris du chantier (project_id). À poser sur toute table de chantier via bf_project_table().';

-- Raccourci des migrations de modules : RLS standard + org_id repris du chantier + index.
create or replace function public.bf_project_table(p_table text, p_read text default 'is_org_staff', p_write text default 'can_edit_org')
returns void language plpgsql as $$
begin
  perform public.bf_enable_rls(p_table, p_read, p_write);
  execute format('drop trigger if exists %I on public.%I', p_table || '_fill_org', p_table);
  execute format('create trigger %I before insert or update on public.%I for each row execute function public.bf_fill_org()', p_table || '_fill_org', p_table);
  execute format('create index if not exists %I on public.%I(project_id)', p_table || '_project_idx', p_table);
end $$;
comment on function public.bf_project_table(text, text, text) is 'À appeler après la création d''une table de chantier (colonnes org_id et project_id) : RLS standard, org_id repris du chantier, index sur project_id.';

-- -----------------------------------------------------------------------------
-- Rôles PAR CHANTIER (§ 2.1) : intervenants extérieurs et entreprises tierces
-- -----------------------------------------------------------------------------
do $$ begin
  create type public.project_role as enum (
    'general_contractor',  -- entrepreneur général (collaborateur ajouté nommément au chantier)
    'client',              -- maître d'ouvrage
    'architect',
    'project_manager',     -- maître d'œuvre distinct de l'architecte
    'subcontractor',
    'coordinator',         -- coordinateur sécurité-santé
    'engineer',            -- ingénieur stabilité, bureau d'études
    'peb_certifier',
    'surveyor',            -- géomètre
    'real_estate_agent'
  );
exception when duplicate_object then null; end $$;

create table if not exists public.project_members (
  id                uuid primary key default gen_random_uuid(),
  org_id            uuid not null references public.organizations(id) on delete cascade,
  project_id        uuid not null references public.projects(id) on delete cascade,
  role              public.project_role not null,
  -- Qui : une fiche du carnet, et/ou un compte, et/ou une entreprise tierce (tous ses membres y accèdent)
  partner_id        uuid references public.partners(id) on delete set null,
  user_id           uuid references auth.users(id) on delete set null,
  member_org_id     uuid references public.organizations(id) on delete set null,
  display_name      text not null default '',
  email             text not null default '',
  phone             text not null default '',
  trade_id          uuid references public.trades(id) on delete set null,
  -- Ce qu'un sous-traitant voit des autres intervenants (§ 2.4) : 1 anonyme (métier), 2 nommé (entreprise), 3 contact
  visibility_level  smallint not null default 1 check (visibility_level between 1 and 3),
  -- Ajustements des droits par personne (§ 2) : {"see_planning":false,…}
  permissions       jsonb not null default '{}'::jsonb,
  status            text not null default 'active' check (status in ('invited', 'active', 'removed')),
  invited_at        timestamptz,
  created_by        uuid references auth.users(id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists project_members_user_idx on public.project_members(user_id) where user_id is not null;
create index if not exists project_members_org_idx on public.project_members(member_org_id) where member_org_id is not null;
drop trigger if exists project_members_updated on public.project_members;
create trigger project_members_updated before update on public.project_members for each row execute function public.set_updated_at();
select public.bf_project_table('project_members');
drop trigger if exists project_members_audit on public.project_members;
create trigger project_members_audit after insert or update or delete on public.project_members for each row execute function public.audit_row();

-- Lots d'un sous-traitant sur le chantier (un membre peut tenir plusieurs lots) : rempli par la migration des lots ci-dessous.

-- Appartenances de l'utilisateur courant à un chantier, comme intervenant extérieur
-- (directement, ou par son entreprise). Le personnel interne n'y figure pas forcément.
create or replace function public.my_project_memberships(p_project uuid default null)
returns setof public.project_members language sql stable security definer set search_path = public as $$
  select pm.* from public.project_members pm
  where pm.status = 'active'
    and (p_project is null or pm.project_id = p_project)
    and (pm.user_id = auth.uid() or pm.member_org_id in (select public.user_orgs()));
$$;

create or replace function public.my_project_role(p_project uuid)
returns public.project_role language sql stable security definer set search_path = public as $$
  select role from public.my_project_memberships(p_project) limit 1;
$$;

create or replace function public.is_project_member(p_project uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.my_project_memberships(p_project));
$$;

-- Personnel interne de l'entreprise du chantier.
create or replace function public.is_project_staff(p_project uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_org_staff((select org_id from public.projects where id = p_project));
$$;

-- Ouvrier de l'entreprise du chantier : lit ses postes et le planning par les vues portal_*, sans les prix.
create or replace function public.is_project_worker(p_project uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.org_role_of((select org_id from public.projects where id = p_project)) = 'worker';
$$;

-- Peut ouvrir le chantier dans l'espace des intervenants.
create or replace function public.can_view_project(p_project uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_project_staff(p_project) or public.is_project_member(p_project) or public.is_project_worker(p_project);
$$;

-- Voit les prix de vente (devis client, avenants, montants facturés) : interne, client, architecte, maître d'œuvre (§ 2.7).
create or replace function public.sees_sale_prices(p_project uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_project_staff(p_project)
      or public.my_project_role(p_project) in ('client', 'architect', 'project_manager', 'general_contractor');
$$;

-- -----------------------------------------------------------------------------
-- Liens à jeton (§ 9.5) : une personne sans compte ouvre UNE action (remettre prix,
-- confirmer une date, déposer un document, signer un PV, espace client).
-- Le jeton en clair n'est jamais stocké : seule son empreinte SHA-256 l'est.
-- -----------------------------------------------------------------------------
create table if not exists public.access_tokens (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations(id) on delete cascade,
  project_id   uuid references public.projects(id) on delete cascade,
  member_id    uuid references public.project_members(id) on delete cascade,
  partner_id   uuid references public.partners(id) on delete cascade,
  purpose      text not null,          -- tender_offer, date_confirm, document_upload, pv_sign, client_space, validation…
  target_type  text,
  target_id    uuid,
  token_hash   text not null unique,
  expires_at   timestamptz not null default (now() + interval '30 days'),
  first_used_at timestamptz,
  last_used_at timestamptz,
  use_count    integer not null default 0,
  revoked_at   timestamptz,
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index if not exists access_tokens_target_idx on public.access_tokens(target_type, target_id);
select public.bf_enable_rls('access_tokens');

-- Crée un lien : rend le jeton EN CLAIR une seule fois (à mettre dans l'URL /p/<jeton>).
create or replace function public.create_access_token(p_org uuid, p_purpose text, p_project uuid default null, p_target_type text default null, p_target_id uuid default null, p_partner uuid default null, p_member uuid default null, p_days integer default 30)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare v_token text := encode(gen_random_bytes(24), 'hex');
begin
  if not (public.can_edit_org(p_org) or public.is_service_context()) then
    raise exception 'Accès refusé';
  end if;
  insert into public.access_tokens (org_id, project_id, member_id, partner_id, purpose, target_type, target_id, token_hash, expires_at, created_by)
  values (p_org, p_project, p_member, p_partner, p_purpose, p_target_type, p_target_id,
          encode(digest(v_token, 'sha256'), 'hex'), now() + make_interval(days => p_days), auth.uid());
  return v_token;
end $$;

-- Résout un jeton (interne aux fonctions token_* des modules) : rend la ligne si le jeton est valide
-- pour l'usage demandé, et compte l'utilisation. Jamais exposée telle quelle à anon.
create or replace function public.resolve_access_token(p_token text, p_purpose text default null)
returns public.access_tokens language plpgsql security definer set search_path = public, extensions as $$
declare v public.access_tokens;
begin
  select * into v from public.access_tokens
  where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex')
    and revoked_at is null and expires_at > now()
    and (p_purpose is null or purpose = p_purpose);
  if v.id is null then
    raise exception 'Lien invalide ou expiré' using errcode = '28000';
  end if;
  update public.access_tokens set use_count = use_count + 1, last_used_at = now(), first_used_at = coalesce(first_used_at, now()) where id = v.id;
  return v;
end $$;
revoke execute on function public.resolve_access_token(text, text) from public, anon, authenticated;

-- Ce que le lien ouvre : seule fonction à jeton du socle (le module portail s'en sert pour aiguiller /p/<jeton>).
create or replace function public.token_info(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.access_tokens;
begin
  v := public.resolve_access_token(p_token, null);
  return jsonb_build_object(
    'purpose', v.purpose, 'target_type', v.target_type, 'target_id', v.target_id, 'expires_at', v.expires_at,
    'project', (select jsonb_build_object('id', p.id, 'name', p.name, 'city', p.city) from public.projects p where p.id = v.project_id),
    'organization', (select jsonb_build_object('name', o.name, 'logo_path', o.logo_path) from public.organizations o where o.id = v.org_id),
    'partner', (select jsonb_build_object('id', pa.id, 'name', pa.name) from public.partners pa where pa.id = v.partner_id));
end $$;

-- -----------------------------------------------------------------------------
-- Bibliothèque de postes de l'entreprise (§ 3.3) : prix de base, cahier des charges type
-- -----------------------------------------------------------------------------
create table if not exists public.library_items (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  code          text not null default '',
  cctb_code     text not null default '',
  label         text not null,
  unit          text not null default 'pce',
  base_price    numeric(14,4) not null default 0,   -- prix de vente de base (classe 1,00)
  cost_price    numeric(14,4),                      -- coût de revient estimé
  vat_rate      numeric(5,2),
  trade_id      uuid references public.trades(id) on delete set null,
  category      text not null default '',           -- lot habituel
  -- Cahier des charges type (§ 5.1)
  spec_description text not null default '',
  spec_materials   text not null default '',
  spec_standards   text not null default '',
  spec_execution   text not null default '',
  spec_included    text not null default '',
  spec_excluded    text not null default '',
  spec_interfaces  text not null default '',
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists library_items_org_idx on public.library_items(org_id, active);
drop trigger if exists library_items_updated on public.library_items;
create trigger library_items_updated before update on public.library_items for each row execute function public.set_updated_at();
select public.bf_enable_rls('library_items', 'is_org_staff', 'can_edit_costs');

-- -----------------------------------------------------------------------------
-- Structure du chantier : lots → postes → sous-postes (§ 3.2)
-- Les postes sont la structure VIVANTE du chantier : identifiants stables, repris par
-- les consultations, le planning, l'avancement et la facturation. Un devis envoyé
-- en est une photographie (table quotes, migration des devis).
-- -----------------------------------------------------------------------------
create table if not exists public.lots (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  project_id  uuid not null references public.projects(id) on delete cascade,
  code        text not null default '',
  name        text not null,
  trade_id    uuid references public.trades(id) on delete set null,   -- chaque lot est rattaché à un métier
  position    integer not null default 0,
  -- Sous-traitant retenu pour le lot (rempli à l'attribution d'une consultation)
  awarded_partner_id uuid references public.partners(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
drop trigger if exists lots_updated on public.lots;
create trigger lots_updated before update on public.lots for each row execute function public.set_updated_at();
select public.bf_project_table('lots');

create table if not exists public.items (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.organizations(id) on delete cascade,
  project_id      uuid not null references public.projects(id) on delete cascade,
  lot_id          uuid not null references public.lots(id) on delete cascade,
  parent_id       uuid references public.items(id) on delete cascade,   -- sous-poste
  kind            text not null default 'item' check (kind in ('item', 'text', 'option')),
  code            text not null default '',
  -- Numérotation imposée par le document d'architecte (§ 3.5), conservée telle quelle
  source_ref      text not null default '',
  label           text not null,
  unit            text not null default 'pce',
  quantity        numeric(14,3) not null default 0,
  unit_price      numeric(14,4) not null default 0,   -- prix de vente unitaire HT
  cost_price      numeric(14,4),                      -- coût budgété unitaire HT
  vat_rate        numeric(5,2),
  trade_id        uuid references public.trades(id) on delete set null,
  origin          text not null default 'free' check (origin in ('library', 'architect', 'free', 'ai')),
  library_item_id uuid references public.library_items(id) on delete set null,
  source_document_id uuid,
  -- Avenant qui a créé ou modifié le poste (null = devis initial)
  change_order_id uuid,
  -- Cahier des charges du poste (§ 5.1)
  spec_description text not null default '',
  spec_materials   text not null default '',
  spec_standards   text not null default '',
  spec_execution   text not null default '',
  spec_included    text not null default '',
  spec_excluded    text not null default '',
  spec_interfaces  text not null default '',
  -- Avancement validé du poste, en % (mis à jour par le module suivi)
  progress_pct    numeric(5,2) not null default 0,
  position        integer not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists items_lot_idx on public.items(lot_id, position);
drop trigger if exists items_updated on public.items;
create trigger items_updated before update on public.items for each row execute function public.set_updated_at();
select public.bf_project_table('items');

-- Lots tenus par un intervenant (sous-traitant d'un ou plusieurs lots, bureau d'études d'une mission)
create table if not exists public.project_member_lots (
  member_id   uuid not null references public.project_members(id) on delete cascade,
  lot_id      uuid not null references public.lots(id) on delete cascade,
  org_id      uuid not null references public.organizations(id) on delete cascade,
  project_id  uuid not null references public.projects(id) on delete cascade,
  primary key (member_id, lot_id)
);
select public.bf_project_table('project_member_lots');

create or replace function public.my_lot_ids(p_project uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select pml.lot_id from public.project_member_lots pml
  where pml.project_id = p_project and pml.member_id in (select id from public.my_project_memberships(p_project));
$$;

-- Totaux d'un chantier (vente et coût budgété), pour la liste et le tableau de bord. Lecture : personnel interne (RLS de items).
create or replace view public.project_totals with (security_invoker = true) as
select p.id as project_id, p.org_id,
       coalesce(sum(i.quantity * i.unit_price) filter (where i.kind = 'item' and not exists (select 1 from public.items c where c.parent_id = i.id)), 0)::numeric(14,2) as sale_total,
       coalesce(sum(i.quantity * coalesce(i.cost_price, 0)) filter (where i.kind = 'item' and not exists (select 1 from public.items c where c.parent_id = i.id)), 0)::numeric(14,2) as cost_total,
       count(distinct i.lot_id) as lot_count,
       count(i.id) filter (where i.kind = 'item') as item_count
from public.projects p
left join public.items i on i.project_id = p.id
group by p.id, p.org_id;
comment on view public.project_totals is 'Totaux HT d''un chantier d''après ses postes feuilles (un poste qui a des sous-postes ne compte pas : ses sous-postes comptent).';

-- -----------------------------------------------------------------------------
-- Espace des intervenants : vues portal_* (lignes ET colonnes filtrées par rôle).
-- Vues « security_barrier » exécutées avec les droits de leur propriétaire : elles
-- contournent la RLS des tables et appliquent leur propre filtre.
-- -----------------------------------------------------------------------------

-- Chantiers où j'interviens (hors personnel interne, qui lit la table projects).
create or replace view public.portal_projects with (security_barrier = true) as
select p.id, p.org_id, o.name as org_name, p.code, p.name, p.status, p.address, p.postal_code, p.city,
       p.start_date, p.planned_end_date,
       case when public.my_project_role(p.id) = 'real_estate_agent' then null else p.contractual_end_date end as contractual_end_date,
       coalesce(public.my_project_role(p.id)::text, 'worker') as my_role
from public.projects p
join public.organizations o on o.id = p.org_id
where public.is_project_member(p.id) or public.is_project_worker(p.id);

-- Intervenants du chantier vus par un intervenant. Un sous-traitant voit les autres selon SON niveau (§ 2.4) :
-- 1 le métier seulement, 2 le nom de l'entreprise, 3 nom, e-mail et téléphone. Les autres rôles voient les contacts.
create or replace view public.portal_project_members with (security_barrier = true) as
select pm.id, pm.project_id, pm.role, pm.trade_id, t.label as trade_label,
       case when me.role = 'subcontractor' and me.visibility_level < 2 and pm.id <> me.id and pm.role = 'subcontractor' then null
            else coalesce(nullif(pm.display_name, ''), pa.name, mo.name) end as name,
       case when me.role = 'subcontractor' and (me.visibility_level < 3 or pm.role <> 'subcontractor') and pm.id <> me.id and pm.role <> 'general_contractor' then null
            when me.role in ('real_estate_agent') then null
            else coalesce(nullif(pm.email, ''), pa.email) end as email,
       case when me.role = 'subcontractor' and (me.visibility_level < 3 or pm.role <> 'subcontractor') and pm.id <> me.id and pm.role <> 'general_contractor' then null
            when me.role in ('real_estate_agent') then null
            else coalesce(nullif(pm.phone, ''), pa.phone) end as phone,
       (pm.id = me.id) as is_me
from public.project_members pm
join lateral (select m.* from public.my_project_memberships(pm.project_id) m limit 1) me on true
left join public.partners pa on pa.id = pm.partner_id
left join public.organizations mo on mo.id = pm.member_org_id
left join public.trades t on t.id = pm.trade_id
where pm.status = 'active'
  -- un sous-traitant ne voit ni le client ni les intervenants hors exécution ; l'agent immobilier ne voit personne d'autre
  and (me.role <> 'subcontractor' or pm.role in ('subcontractor', 'general_contractor') or pm.id = me.id)
  and (me.role <> 'real_estate_agent' or pm.id = me.id);

-- Lots visibles : tous pour client, architecte, maître d'œuvre ; les siens pour un sous-traitant ou un bureau d'études.
create or replace view public.portal_lots with (security_barrier = true) as
select l.id, l.project_id, l.code, l.name, l.trade_id, l.position
from public.lots l
where (public.my_project_role(l.project_id) in ('client', 'architect', 'project_manager', 'general_contractor'))
   or (public.my_project_role(l.project_id) in ('subcontractor', 'coordinator', 'engineer', 'peb_certifier', 'surveyor') and l.id in (select public.my_lot_ids(l.project_id)))
   or public.is_project_worker(l.project_id);

-- Postes visibles. Prix de vente : client, architecte, maître d'œuvre. Jamais pour un sous-traitant ni un ouvrier.
-- Coût budgété : jamais ici.
create or replace view public.portal_items with (security_barrier = true) as
select i.id, i.project_id, i.lot_id, i.parent_id, i.kind, i.code, i.source_ref, i.label, i.unit, i.quantity,
       case when public.my_project_role(i.project_id) in ('client', 'architect', 'project_manager', 'general_contractor') then i.unit_price end as unit_price,
       case when public.my_project_role(i.project_id) in ('client', 'architect', 'project_manager', 'general_contractor') then i.vat_rate end as vat_rate,
       i.trade_id, i.spec_description, i.spec_materials, i.spec_standards, i.spec_execution, i.spec_included, i.spec_excluded, i.spec_interfaces,
       i.progress_pct, i.position
from public.items i
where i.lot_id in (select id from public.portal_lots pl where pl.project_id = i.project_id);
