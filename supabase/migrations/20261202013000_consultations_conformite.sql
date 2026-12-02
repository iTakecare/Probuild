-- =============================================================================
-- BuildFlow v2 — 04 : APPELS D'OFFRES AUX SOUS-TRAITANTS, CAHIER DES CHARGES,
-- CONFORMITÉ, PRÉSENCES (§ 4 et 5)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Clauses générales (§ 5.3) et matrice des interfaces entre métiers (§ 5.2)
-- -----------------------------------------------------------------------------
create table if not exists public.clauses (
  id        uuid primary key default gen_random_uuid(),
  org_id    uuid not null references public.organizations(id) on delete cascade,
  category  text not null default '',     -- sous-traitance, pénalités, nettoyage, sécurité, horaires
  title     text not null,
  body      text not null default '',
  active    boolean not null default true,
  position  integer not null default 0,
  created_at timestamptz not null default now()
);
select public.bf_enable_rls('clauses', 'is_org_staff', 'can_edit_costs');

create table if not exists public.interface_tasks (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  project_id  uuid references public.projects(id) on delete cascade,   -- null = modèle de l'entreprise
  label       text not null,
  -- Responsables : métiers concernés, ou l'entrepreneur général, ou « chaque sous-traitant »
  trade_ids   uuid[] not null default '{}',
  responsible text not null default 'trades' check (responsible in ('trades', 'general_contractor', 'each_subcontractor')),
  note        text not null default '',
  position    integer not null default 0
);
select public.bf_enable_rls('interface_tasks');
drop trigger if exists interface_tasks_fill_org on public.interface_tasks;
create trigger interface_tasks_fill_org before insert or update on public.interface_tasks for each row execute function public.bf_fill_org();

-- -----------------------------------------------------------------------------
-- Appels d'offres (§ 4) : un appel par lot, la même description pour tous les consultés
-- -----------------------------------------------------------------------------
create table if not exists public.tenders (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizations(id) on delete cascade,
  project_id     uuid not null references public.projects(id) on delete cascade,
  lot_id         uuid references public.lots(id) on delete set null,
  number         text not null default '',
  title          text not null,
  description    text not null default '',     -- description courte ou renvoi au cahier des charges détaillé
  -- Point de départ (§ 4.2) : visit (photos commentées), document (offre à compléter importée), reassign (devis existant)
  origin         text not null default 'visit' check (origin in ('visit', 'document', 'reassign')),
  status         text not null default 'draft' check (status in ('draft', 'sent', 'closed', 'awarded', 'cancelled')),
  deadline       timestamptz,
  reminder_every_days integer not null default 1,
  public_qa      boolean not null default false,     -- mode marché public : questions et réponses visibles de tous, anonymes
  partial_allowed boolean not null default false,    -- offre partielle autorisée (§ 4.9)
  clauses_acceptance_required boolean not null default false,
  target_margin_pct numeric(5,2),                    -- marge visée : sert à afficher le prix d'achat maximal (interne)
  sent_at        timestamptz,
  sent_by        uuid references auth.users(id) on delete set null,
  awarded_offer_id uuid,
  awarded_at     timestamptz,
  awarded_by     uuid references auth.users(id) on delete set null,
  created_by     uuid references auth.users(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
drop trigger if exists tenders_updated on public.tenders;
create trigger tenders_updated before update on public.tenders for each row execute function public.set_updated_at();
select public.bf_project_table('tenders', 'can_see_costs', 'can_edit_costs');
drop trigger if exists tenders_audit on public.tenders;
create trigger tenders_audit after insert or update or delete on public.tenders for each row execute function public.audit_row();

-- Postes de l'appel d'offres : copie figée de la description (jamais le prix de vente).
create table if not exists public.tender_items (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  project_id  uuid not null references public.projects(id) on delete cascade,
  tender_id   uuid not null references public.tenders(id) on delete cascade,
  item_id     uuid references public.items(id) on delete set null,
  code        text not null default '',
  label       text not null,
  unit        text not null default 'pce',
  quantity    numeric(14,3) not null default 0,
  description text not null default '',
  position    integer not null default 0
);
create index if not exists tender_items_tender_idx on public.tender_items(tender_id, position);
select public.bf_project_table('tender_items', 'can_see_costs', 'can_edit_costs');

create table if not exists public.tender_clauses (
  tender_id   uuid not null references public.tenders(id) on delete cascade,
  clause_id   uuid not null references public.clauses(id) on delete cascade,
  org_id      uuid not null references public.organizations(id) on delete cascade,
  project_id  uuid not null references public.projects(id) on delete cascade,
  primary key (tender_id, clause_id)
);
select public.bf_project_table('tender_clauses', 'can_see_costs', 'can_edit_costs');

-- Sous-traitants consultés (choisis à la main), chacun avec son lien à jeton.
create table if not exists public.tender_invitations (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations(id) on delete cascade,
  project_id   uuid not null references public.projects(id) on delete cascade,
  tender_id    uuid not null references public.tenders(id) on delete cascade,
  partner_id   uuid not null references public.partners(id) on delete cascade,
  access_token_id uuid references public.access_tokens(id) on delete set null,
  status       text not null default 'draft' check (status in ('draft', 'invited', 'viewed', 'declined', 'submitted', 'awarded', 'not_retained')),
  sent_at      timestamptz,
  viewed_at    timestamptz,
  declined_reason text not null default '',
  clauses_accepted_at timestamptz,
  clauses_accepted_by text not null default '',
  last_reminder_at timestamptz,
  reminder_count integer not null default 0,
  not_retained_notified_at timestamptz,
  created_at   timestamptz not null default now(),
  unique (tender_id, partner_id)
);
select public.bf_project_table('tender_invitations', 'can_see_costs', 'can_edit_costs');

-- Offres remises. Une offre remise n'est jamais modifiée : une nouvelle version la remplace après accord (§ 4.9).
create table if not exists public.tender_offers (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizations(id) on delete cascade,
  project_id     uuid not null references public.projects(id) on delete cascade,
  tender_id      uuid not null references public.tenders(id) on delete cascade,
  invitation_id  uuid not null references public.tender_invitations(id) on delete cascade,
  partner_id     uuid not null references public.partners(id) on delete cascade,
  version        integer not null default 1,
  -- submitted, late (remise en retard), change_requested (demande de modification en attente), replaced, accepted, rejected
  status         text not null default 'submitted' check (status in ('submitted', 'late', 'change_requested', 'replaced', 'accepted', 'rejected')),
  is_late        boolean not null default false,
  is_partial     boolean not null default false,
  submitted_at   timestamptz not null default now(),
  submitted_by_name text not null default '',
  lead_time_days integer,                 -- délai d'intervention (obligatoire à la remise)
  available_from date,
  availability_note text not null default '',
  global_discount numeric(14,2) not null default 0,   -- remise globale d'une offre groupée, à part
  comment        text not null default '',
  attachment_path text,                   -- devis propre du sous-traitant, en complément
  total          numeric(14,2) not null default 0,
  replaces_offer_id uuid references public.tender_offers(id) on delete set null,
  decided_at     timestamptz,
  decided_by     uuid references auth.users(id) on delete set null
);
create index if not exists tender_offers_tender_idx on public.tender_offers(tender_id);
select public.bf_project_table('tender_offers', 'can_see_costs', 'can_edit_costs');
drop trigger if exists tender_offers_audit on public.tender_offers;
create trigger tender_offers_audit after insert or update or delete on public.tender_offers for each row execute function public.audit_row();

create table if not exists public.tender_offer_items (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.organizations(id) on delete cascade,
  project_id      uuid not null references public.projects(id) on delete cascade,
  offer_id        uuid not null references public.tender_offers(id) on delete cascade,
  tender_item_id  uuid not null references public.tender_items(id) on delete cascade,
  unit_price      numeric(14,4),
  not_quoted      boolean not null default false,
  remark          text not null default '',
  quantity_issue  text not null default '',     -- erreur de quantité signalée
  variant_label   text not null default '',     -- variante proposée, chiffrée à part
  variant_unit_price numeric(14,4),
  unique (offer_id, tender_item_id)
);
select public.bf_project_table('tender_offer_items', 'can_see_costs', 'can_edit_costs');

create table if not exists public.tender_questions (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizations(id) on delete cascade,
  project_id     uuid not null references public.projects(id) on delete cascade,
  tender_id      uuid not null references public.tenders(id) on delete cascade,
  invitation_id  uuid references public.tender_invitations(id) on delete cascade,
  tender_item_id uuid references public.tender_items(id) on delete set null,
  question       text not null,
  asked_at       timestamptz not null default now(),
  answer         text not null default '',
  answered_at    timestamptz,
  answered_by    uuid references auth.users(id) on delete set null
);
select public.bf_project_table('tender_questions', 'can_see_costs', 'can_edit_costs');

-- -----------------------------------------------------------------------------
-- Bons de commande et contrats de sous-traitance (§ 4.7, 8.2)
-- -----------------------------------------------------------------------------
create table if not exists public.purchase_orders (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  project_id    uuid not null references public.projects(id) on delete cascade,
  lot_id        uuid references public.lots(id) on delete set null,
  partner_id    uuid not null references public.partners(id) on delete restrict,
  tender_offer_id uuid references public.tender_offers(id) on delete set null,
  change_order_id uuid,
  kind          text not null default 'subcontract' check (kind in ('subcontract', 'materials', 'complementary')),
  number        text not null default '',
  title         text not null default '',
  amount        numeric(14,2) not null default 0,
  status        text not null default 'draft' check (status in ('draft', 'sent', 'accepted', 'cancelled')),
  -- Rien n'est envoyé automatiquement : l'entrepreneur décide (§ 4.7)
  sent_at       timestamptz,
  pdf_path      text,
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now()
);
select public.bf_project_table('purchase_orders', 'can_see_costs', 'can_edit_costs');
drop trigger if exists purchase_orders_audit on public.purchase_orders;
create trigger purchase_orders_audit after insert or update or delete on public.purchase_orders for each row execute function public.audit_row();

create table if not exists public.purchase_order_items (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  project_id  uuid not null references public.projects(id) on delete cascade,
  purchase_order_id uuid not null references public.purchase_orders(id) on delete cascade,
  item_id     uuid references public.items(id) on delete set null,
  label       text not null,
  unit        text not null default 'pce',
  quantity    numeric(14,3) not null default 0,
  unit_price  numeric(14,4) not null default 0,
  position    integer not null default 0
);
select public.bf_project_table('purchase_order_items', 'can_see_costs', 'can_edit_costs');

-- -----------------------------------------------------------------------------
-- Conformité : documents du sous-traitant (§ 5.4). Un document valide reste attaché
-- à la fiche du sous-traitant et sert pour ses autres chantiers jusqu'à son expiration.
-- -----------------------------------------------------------------------------
create table if not exists public.partner_documents (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  partner_id    uuid not null references public.partners(id) on delete cascade,
  -- onss_30bis, fiscal_30bis, rc_pro, decennale, acces_profession, bce, vca, other
  kind          text not null,
  label         text not null default '',
  file_path     text,
  issued_at     date,
  expires_at    date,
  status        text not null default 'submitted' check (status in ('requested', 'submitted', 'validated', 'refused', 'expired')),
  validated_by  uuid references auth.users(id) on delete set null,
  validated_at  timestamptz,
  note          text not null default '',
  created_at    timestamptz not null default now()
);
create index if not exists partner_documents_partner_idx on public.partner_documents(partner_id, kind);
select public.bf_enable_rls('partner_documents');

-- Documents exigés pour CE sous-traitant sur CE chantier, cochés à l'acceptation de l'offre.
create table if not exists public.document_requirements (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  project_id    uuid not null references public.projects(id) on delete cascade,
  partner_id    uuid not null references public.partners(id) on delete cascade,
  kind          text not null,
  label         text not null default '',
  status        text not null default 'requested' check (status in ('requested', 'submitted', 'validated', 'waived')),
  partner_document_id uuid references public.partner_documents(id) on delete set null,
  requested_at  timestamptz not null default now(),
  -- Démarrage avec un document manquant ou expiré : dérogation horodatée du gestionnaire ou d'un administrateur (§ 5.6)
  waived_by     uuid references auth.users(id) on delete set null,
  waived_at     timestamptz,
  waiver_reason text not null default '',
  unique (project_id, partner_id, kind)
);
select public.bf_project_table('document_requirements');

-- -----------------------------------------------------------------------------
-- Présences (§ 5.5) : pointage d'arrivée et de départ, QR du chantier, géolocalisation en contrôle
-- -----------------------------------------------------------------------------
create table if not exists public.attendance (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations(id) on delete cascade,
  project_id   uuid not null references public.projects(id) on delete cascade,
  user_id      uuid references auth.users(id) on delete set null,
  partner_id   uuid references public.partners(id) on delete set null,   -- ouvrier d'un sous-traitant
  worker_name  text not null default '',
  item_id      uuid references public.items(id) on delete set null,     -- imputation au poste quand c'est possible (§ 8.6)
  check_in     timestamptz not null default now(),
  check_out    timestamptz,
  method       text not null default 'manual' check (method in ('qr', 'manual', 'import')),
  latitude     numeric(9,6),
  longitude    numeric(9,6),
  -- Coût horaire figé au pointage (main-d'œuvre propre) : la marge passée ne bouge pas si le coût change
  hourly_cost  numeric(10,2),
  note         text not null default '',
  created_at   timestamptz not null default now()
);
create index if not exists attendance_day_idx on public.attendance(project_id, check_in);
select public.bf_project_table('attendance');
-- Un ouvrier ou un intervenant pointe pour lui-même et relit ses pointages.
drop policy if exists attendance_self_select on public.attendance;
create policy attendance_self_select on public.attendance for select to authenticated using (user_id = auth.uid());
drop policy if exists attendance_self_insert on public.attendance;
create policy attendance_self_insert on public.attendance for insert to authenticated with check (user_id = auth.uid() and public.can_view_project(project_id));
drop policy if exists attendance_self_update on public.attendance;
create policy attendance_self_update on public.attendance for update to authenticated using (user_id = auth.uid() and check_out is null) with check (user_id = auth.uid());

-- Jeton du QR affiché sur le chantier (un par chantier, renouvelable).
alter table public.projects add column if not exists attendance_code text;
