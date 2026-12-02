-- =============================================================================
-- BuildFlow v2 — 05 : PLANNING (§ 6) ET SUIVI D'EXÉCUTION (§ 7)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Phases : la vue du client regroupe les tâches en grandes étapes (§ 2.3)
-- -----------------------------------------------------------------------------
create table if not exists public.phases (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  project_id  uuid not null references public.projects(id) on delete cascade,
  name        text not null,
  position    integer not null default 0
);
select public.bf_project_table('phases');

-- -----------------------------------------------------------------------------
-- Tâches du Gantt, dépendances, jalons (§ 6.1)
-- -----------------------------------------------------------------------------
create table if not exists public.schedule_tasks (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  project_id    uuid not null references public.projects(id) on delete cascade,
  lot_id        uuid references public.lots(id) on delete set null,
  item_id       uuid references public.items(id) on delete set null,
  phase_id      uuid references public.phases(id) on delete set null,
  name          text not null,
  start_date    date not null,
  end_date      date not null,
  duration_days integer not null default 1,     -- jours ouvrés
  assigned_partner_id uuid references public.partners(id) on delete set null,
  assigned_member_id  uuid references public.project_members(id) on delete set null,
  is_milestone  boolean not null default false,
  milestone_kind text,                          -- start, reception, contractual_end, other
  status        text not null default 'planned' check (status in ('planned', 'in_progress', 'done', 'cancelled')),
  progress_pct  numeric(5,2) not null default 0,
  -- Confirmation de venue par le sous-traitant à J-n (§ 6.2)
  confirmation_status text not null default 'none' check (confirmation_status in ('none', 'pending', 'confirmed', 'refused')),
  confirmation_due date,
  confirmed_at  timestamptz,
  confirmed_by_name text not null default '',
  -- Étape bloquée tant que la check-list du métier n'est pas complète (§ 7.5)
  checklist_required boolean not null default false,
  color         text,
  position      integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (end_date >= start_date)
);
drop trigger if exists schedule_tasks_updated on public.schedule_tasks;
create trigger schedule_tasks_updated before update on public.schedule_tasks for each row execute function public.set_updated_at();
select public.bf_project_table('schedule_tasks');

create table if not exists public.schedule_dependencies (
  task_id       uuid not null references public.schedule_tasks(id) on delete cascade,
  depends_on_id uuid not null references public.schedule_tasks(id) on delete cascade,
  org_id        uuid not null references public.organizations(id) on delete cascade,
  project_id    uuid not null references public.projects(id) on delete cascade,
  lag_days      integer not null default 0,     -- temps d'attente (séchage d'une chape…)
  primary key (task_id, depends_on_id),
  check (task_id <> depends_on_id)
);
select public.bf_project_table('schedule_dependencies');

-- -----------------------------------------------------------------------------
-- Glissements : aucune modification proposée n'est publiée telle quelle (§ 2.5, 6.3, 6.7)
-- -----------------------------------------------------------------------------
create table if not exists public.schedule_changes (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.organizations(id) on delete cascade,
  project_id      uuid not null references public.projects(id) on delete cascade,
  task_id         uuid not null references public.schedule_tasks(id) on delete cascade,
  kind            text not null default 'delay' check (kind in ('delay', 'date_proposal', 'replanning', 'refusal')),
  reason          text not null default '',
  requested_by    uuid references auth.users(id) on delete set null,
  requested_by_member uuid references public.project_members(id) on delete set null,
  requested_by_name text not null default '',
  old_start       date,
  old_end         date,
  new_start       date,
  new_end         date,
  -- Impact calculé : [{task_id, name, old_start, old_end, new_start, new_end, partner_id}], et nouvelle date de fin du chantier
  impact          jsonb not null default '[]'::jsonb,
  old_project_end date,
  new_project_end date,
  status          text not null default 'proposed' check (status in ('proposed', 'validated', 'adjusted', 'refused', 'cancelled')),
  -- Validation par une personne habilitée ou par l'agent (2 jours ouvrés au plus, sans impact sur la date de fin : § 2.7)
  decided_by      uuid references auth.users(id) on delete set null,
  decided_by_kind text not null default 'user' check (decided_by_kind in ('user', 'agent')),
  decided_at      timestamptz,
  decision_note   text not null default '',
  created_at      timestamptz not null default now()
);
select public.bf_project_table('schedule_changes');
drop trigger if exists schedule_changes_audit on public.schedule_changes;
create trigger schedule_changes_audit after insert or update or delete on public.schedule_changes for each row execute function public.audit_row();

-- Indisponibilités déclarées par le sous-traitant lui-même (§ 6.5) : anonymes pour l'entrepreneur (ni où, ni pour qui).
create table if not exists public.partner_unavailabilities (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  partner_id  uuid not null references public.partners(id) on delete cascade,
  date_from   date not null,
  date_to     date not null,
  source      text not null default 'declared' check (source in ('declared', 'own_projects')),
  created_at  timestamptz not null default now(),
  check (date_to >= date_from)
);
select public.bf_enable_rls('partner_unavailabilities');

-- Modèles de planning par type de chantier (§ 6.1)
create table if not exists public.schedule_templates (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.organizations(id) on delete cascade,
  name       text not null,
  -- [{name, trade_key, duration_days, depends_on:[index], lag_days, phase}]
  tasks      jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
select public.bf_enable_rls('schedule_templates');

-- Planning vu par les intervenants : détaillé pour architecte, maître d'œuvre, sous-traitants et techniques ; le client
-- passe par portal_phases (étapes). L'agent immobilier ne voit que les dates du chantier (portal_projects).
create or replace view public.portal_schedule with (security_barrier = true) as
select st.id, st.project_id, st.lot_id, st.phase_id, st.name, st.start_date, st.end_date, st.duration_days,
       st.is_milestone, st.milestone_kind, st.status, st.progress_pct, st.confirmation_status, st.confirmation_due,
       st.assigned_member_id,
       (st.assigned_member_id in (select id from public.my_project_memberships(st.project_id))) as is_mine
from public.schedule_tasks st
where public.my_project_role(st.project_id) in ('architect', 'project_manager', 'subcontractor', 'coordinator', 'engineer', 'peb_certifier', 'surveyor', 'general_contractor')
   or public.is_project_worker(st.project_id);

create or replace view public.portal_phases with (security_barrier = true) as
select ph.id, ph.project_id, ph.name, ph.position,
       min(st.start_date) as start_date, max(st.end_date) as end_date,
       coalesce(round(avg(st.progress_pct) filter (where not st.is_milestone), 0), 0) as progress_pct
from public.phases ph
left join public.schedule_tasks st on st.phase_id = ph.id and st.status <> 'cancelled'
where public.is_project_member(ph.project_id)
group by ph.id, ph.project_id, ph.name, ph.position;

-- -----------------------------------------------------------------------------
-- Journal de chantier (§ 7.1) : tout intervenant l'alimente, un chef de chantier ou un administrateur valide
-- -----------------------------------------------------------------------------
create table if not exists public.journal_entries (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  project_id    uuid not null references public.projects(id) on delete cascade,
  lot_id        uuid references public.lots(id) on delete set null,
  entry_date    date not null default current_date,
  body          text not null default '',
  weather       text not null default '',
  -- Personnes présentes, pour en faire un compte rendu : [{name, company}]
  attendees     jsonb not null default '[]'::jsonb,
  source        text not null default 'app' check (source in ('app', 'whatsapp', 'import')),
  status        text not null default 'submitted' check (status in ('draft', 'submitted', 'validated', 'rejected')),
  author_id     uuid references auth.users(id) on delete set null,
  author_member_id uuid references public.project_members(id) on delete set null,
  author_name   text not null default '',
  validated_by  uuid references auth.users(id) on delete set null,
  validated_at  timestamptz,
  created_at    timestamptz not null default now()
);
select public.bf_project_table('journal_entries');
-- Un intervenant écrit ses entrées et les relit ; le journal officiel (validé) est lisible des intervenants techniques.
drop policy if exists journal_entries_member_select on public.journal_entries;
create policy journal_entries_member_select on public.journal_entries for select to authenticated
  using (author_id = auth.uid() or (status = 'validated' and public.my_project_role(project_id) in ('architect', 'project_manager', 'coordinator', 'engineer')));
drop policy if exists journal_entries_member_insert on public.journal_entries;
create policy journal_entries_member_insert on public.journal_entries for insert to authenticated
  with check (author_id = auth.uid() and status in ('draft', 'submitted') and validated_by is null and public.can_view_project(project_id));

-- -----------------------------------------------------------------------------
-- Avancement (§ 7.2) : déclaré poste par poste, validé par le chef de chantier, contrôlé par un administrateur
-- -----------------------------------------------------------------------------
create table if not exists public.progress_statements (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  project_id    uuid not null references public.projects(id) on delete cascade,
  number        integer not null default 1,
  period_end    date not null default current_date,
  partner_id    uuid references public.partners(id) on delete set null,   -- null = état d'avancement global du chantier
  status        text not null default 'declared' check (status in ('draft', 'declared', 'validated', 'controlled', 'invoiced', 'rejected')),
  declared_by   uuid references auth.users(id) on delete set null,
  declared_by_name text not null default '',
  validated_by  uuid references auth.users(id) on delete set null,    -- chef de chantier
  validated_at  timestamptz,
  controlled_by uuid references auth.users(id) on delete set null,    -- administrateur, avant toute facture
  controlled_at timestamptz,
  note          text not null default '',
  created_at    timestamptz not null default now()
);
select public.bf_project_table('progress_statements');
drop trigger if exists progress_statements_audit on public.progress_statements;
create trigger progress_statements_audit after insert or update or delete on public.progress_statements for each row execute function public.audit_row();

create table if not exists public.progress_lines (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  project_id    uuid not null references public.projects(id) on delete cascade,
  statement_id  uuid not null references public.progress_statements(id) on delete cascade,
  item_id       uuid not null references public.items(id) on delete cascade,
  previous_pct  numeric(5,2) not null default 0,
  declared_pct  numeric(5,2) not null default 0 check (declared_pct between 0 and 100),
  validated_pct numeric(5,2) check (validated_pct between 0 and 100),
  note          text not null default '',
  unique (statement_id, item_id)
);
select public.bf_project_table('progress_lines');

-- -----------------------------------------------------------------------------
-- Réceptions et PV (§ 7.4)
-- -----------------------------------------------------------------------------
create table if not exists public.receptions (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  project_id    uuid not null references public.projects(id) on delete cascade,
  -- subcontract : entre l'entrepreneur et le sous-traitant ; client_provisional / client_final : avec le client
  kind          text not null check (kind in ('subcontract', 'client_provisional', 'client_final')),
  scope         text not null default 'project' check (scope in ('project', 'lot', 'item', 'statement')),
  lot_id        uuid references public.lots(id) on delete set null,
  item_id       uuid references public.items(id) on delete set null,
  statement_id  uuid references public.progress_statements(id) on delete set null,
  partner_id    uuid references public.partners(id) on delete set null,
  reception_date date not null default current_date,
  status        text not null default 'draft' check (status in ('draft', 'to_sign', 'signed', 'refused')),
  -- Signatures horodatées : [{role, name, signed_at, method, member_id}] ; hors connexion : confirmée à la synchronisation
  signatures    jsonb not null default '[]'::jsonb,
  with_architect boolean not null default false,
  remarks       text not null default '',
  pv_path       text,
  -- Réception définitive attendue (rappel à l'échéance)
  final_due_date date,
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now()
);
select public.bf_project_table('receptions');
drop trigger if exists receptions_audit on public.receptions;
create trigger receptions_audit after insert or update or delete on public.receptions for each row execute function public.audit_row();

-- -----------------------------------------------------------------------------
-- Réserves et problèmes (§ 7.3)
-- -----------------------------------------------------------------------------
create table if not exists public.reserves (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  project_id    uuid not null references public.projects(id) on delete cascade,
  lot_id        uuid references public.lots(id) on delete set null,
  item_id       uuid references public.items(id) on delete set null,
  reception_id  uuid references public.receptions(id) on delete set null,
  plan_annotation_id uuid references public.plan_annotations(id) on delete set null,
  number        integer not null default 0,
  title         text not null,
  description   text not null default '',
  room          text not null default '',
  severity      text not null default 'normal' check (severity in ('minor', 'normal', 'blocking')),
  assigned_partner_id uuid references public.partners(id) on delete set null,
  assigned_member_id  uuid references public.project_members(id) on delete set null,
  due_date      date,
  -- open → assigned → fixed (corrigée par le sous-traitant, photo de preuve) → lifted (levée validée)
  status        text not null default 'open' check (status in ('open', 'assigned', 'fixed', 'lifted', 'rejected', 'cancelled')),
  detected_by   uuid references auth.users(id) on delete set null,
  detected_by_name text not null default '',
  fixed_at      timestamptz,
  fixed_note    text not null default '',
  lifted_by     uuid references auth.users(id) on delete set null,
  lifted_at     timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
drop trigger if exists reserves_updated on public.reserves;
create trigger reserves_updated before update on public.reserves for each row execute function public.set_updated_at();
select public.bf_project_table('reserves');
drop trigger if exists reserves_audit on public.reserves;
create trigger reserves_audit after insert or update or delete on public.reserves for each row execute function public.audit_row();

-- Réserves vues par les intervenants : les siennes pour un sous-traitant, toutes pour architecte et maître d'œuvre.
create or replace view public.portal_reserves with (security_barrier = true) as
select r.id, r.project_id, r.lot_id, r.item_id, r.number, r.title, r.description, r.room, r.severity, r.due_date, r.status,
       r.fixed_at, r.fixed_note, r.lifted_at, r.created_at,
       (r.assigned_member_id in (select id from public.my_project_memberships(r.project_id))) as is_mine
from public.reserves r
where public.my_project_role(r.project_id) in ('architect', 'project_manager', 'general_contractor')
   or r.assigned_member_id in (select id from public.my_project_memberships(r.project_id));

-- -----------------------------------------------------------------------------
-- Check-lists par métier et photos obligatoires (§ 7.5)
-- -----------------------------------------------------------------------------
create table if not exists public.checklist_templates (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.organizations(id) on delete cascade,
  trade_id   uuid references public.trades(id) on delete set null,
  name       text not null,
  stage      text not null default '',      -- étape clé : « avant fermeture des cloisons »
  -- [{label, photo_required, peb}]
  items      jsonb not null default '[]'::jsonb,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
select public.bf_enable_rls('checklist_templates');

create table if not exists public.checklist_runs (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  project_id    uuid not null references public.projects(id) on delete cascade,
  template_id   uuid references public.checklist_templates(id) on delete set null,
  lot_id        uuid references public.lots(id) on delete set null,
  task_id       uuid references public.schedule_tasks(id) on delete set null,
  name          text not null,
  -- [{label, photo_required, done, document_id, done_by, done_at, note}]
  answers       jsonb not null default '[]'::jsonb,
  status        text not null default 'open' check (status in ('open', 'complete', 'waived')),
  completed_at  timestamptz,
  -- Dérogation horodatée d'un administrateur
  waived_by     uuid references auth.users(id) on delete set null,
  waived_at     timestamptz,
  waiver_reason text not null default '',
  created_at    timestamptz not null default now()
);
select public.bf_project_table('checklist_runs');
