-- =============================================================================
-- BuildFlow v2 — 06 : FINANCES (§ 8), COMMUNICATION ET VALIDATIONS (§ 2.6, 9),
-- ESPACE CLIENT ET ÉVALUATION (§ 10)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Validations formelles et choix soumis (§ 2.6, 9.3) : qui a validé, quand, sur quelle version
-- -----------------------------------------------------------------------------
create table if not exists public.validation_requests (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  project_id    uuid not null references public.projects(id) on delete cascade,
  -- choice (matériau, variante), price, date, change_order, plan, reserve_lift, brand_equivalent, finish_choice
  kind          text not null,
  title         text not null,
  description   text not null default '',
  -- Options proposées : [{key, label, price_delta, delay_days, description, photo_path}]
  options       jsonb not null default '[]'::jsonb,
  target_type   text,
  target_id     uuid,
  target_version integer not null default 1,
  -- Validateurs requis : rôles de chantier (client, architect…) ; toutes les réponses requises doivent être favorables
  required_roles public.project_role[] not null default '{}',
  due_date      date,
  status        text not null default 'pending' check (status in ('draft', 'pending', 'approved', 'refused', 'expired', 'applied', 'cancelled')),
  chosen_option text,
  -- Retard que ce choix entraîne s'il bloque une commande (§ 2.7)
  blocks_task_id uuid references public.schedule_tasks(id) on delete set null,
  reminder_mid_sent_at timestamptz,
  reminder_eve_sent_at timestamptz,
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  closed_at     timestamptz
);
select public.bf_project_table('validation_requests');
drop trigger if exists validation_requests_audit on public.validation_requests;
create trigger validation_requests_audit after insert or update or delete on public.validation_requests for each row execute function public.audit_row();

-- Une réponse par validateur : horodatée et signée. L'absence de réponse ne vaut jamais accord ; le refus est motivé.
create table if not exists public.validation_responses (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  project_id    uuid not null references public.projects(id) on delete cascade,
  request_id    uuid not null references public.validation_requests(id) on delete cascade,
  member_id     uuid references public.project_members(id) on delete set null,
  user_id       uuid references auth.users(id) on delete set null,
  role          text not null default '',
  responder_name text not null default '',
  decision      text not null check (decision in ('approved', 'refused')),
  chosen_option text,
  reason        text not null default '',
  target_version integer not null default 1,
  responded_at  timestamptz not null default now(),
  check (decision <> 'refused' or length(trim(reason)) > 0)
);
select public.bf_project_table('validation_responses');
drop trigger if exists validation_responses_audit on public.validation_responses;
create trigger validation_responses_audit after insert on public.validation_responses for each row execute function public.audit_row();

-- Demandes adressées à l'intervenant courant (son rôle fait partie des validateurs requis).
create or replace view public.portal_validation_requests with (security_barrier = true) as
select vr.id, vr.project_id, vr.kind, vr.title, vr.description, vr.options, vr.target_type, vr.target_id, vr.target_version,
       vr.due_date, vr.status, vr.chosen_option, vr.created_at
from public.validation_requests vr
where vr.status <> 'draft' and public.my_project_role(vr.project_id) = any (vr.required_roles);

-- -----------------------------------------------------------------------------
-- Avenants (§ 8.2)
-- -----------------------------------------------------------------------------
create table if not exists public.change_orders (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizations(id) on delete cascade,
  project_id     uuid not null references public.projects(id) on delete cascade,
  lot_id         uuid references public.lots(id) on delete set null,
  number         text not null default '',
  title          text not null,
  description    text not null default '',
  -- Demande : qui et quand
  requested_by   uuid references auth.users(id) on delete set null,
  requested_by_role text not null default '',     -- site_manager, client, architect…
  requested_by_name text not null default '',
  requested_at   timestamptz not null default now(),
  -- Chiffrage
  sale_amount    numeric(14,2) not null default 0,     -- prix de vente au client, HT
  cost_amount    numeric(14,2) not null default 0,     -- coût du sous-traitant concerné, HT
  vat_rate       numeric(5,2),
  partner_id     uuid references public.partners(id) on delete set null,
  delay_days     integer not null default 0,
  -- requested → priced → (awaiting_approval, si l'accord du client ou de l'architecte est demandé) → validated → executed
  status         text not null default 'requested' check (status in ('requested', 'priced', 'awaiting_approval', 'validated', 'refused', 'executed', 'cancelled')),
  needs_external_approval boolean not null default false,
  validation_request_id uuid references public.validation_requests(id) on delete set null,
  -- Validation par le gestionnaire du chantier : c'est toujours lui qui valide
  validated_by   uuid references auth.users(id) on delete set null,
  validated_at   timestamptz,
  refused_reason text not null default '',
  purchase_order_id uuid references public.purchase_orders(id) on delete set null,
  origin         text not null default 'manual',     -- manual, finish_choice, brand_equivalent, validation
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
drop trigger if exists change_orders_updated on public.change_orders;
create trigger change_orders_updated before update on public.change_orders for each row execute function public.set_updated_at();
select public.bf_project_table('change_orders');
drop trigger if exists change_orders_audit on public.change_orders;
create trigger change_orders_audit after insert or update or delete on public.change_orders for each row execute function public.audit_row();

do $$ begin
  alter table public.items add constraint items_change_order_fk foreign key (change_order_id) references public.change_orders(id) on delete set null;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.purchase_orders add constraint purchase_orders_change_order_fk foreign key (change_order_id) references public.change_orders(id) on delete set null;
exception when duplicate_object then null; end $$;

-- Avenants vus par le client, l'architecte et le maître d'œuvre : prix de vente, jamais le coût.
create or replace view public.portal_change_orders with (security_barrier = true) as
select co.id, co.project_id, co.lot_id, co.number, co.title, co.description, co.sale_amount, co.vat_rate, co.delay_days,
       co.status, co.requested_at, co.validated_at
from public.change_orders co
where co.status in ('awaiting_approval', 'validated', 'executed') and public.my_project_role(co.project_id) in ('client', 'architect', 'project_manager');

-- -----------------------------------------------------------------------------
-- Facturation du client (§ 8.3)
-- -----------------------------------------------------------------------------
create table if not exists public.invoices (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizations(id) on delete cascade,
  project_id     uuid not null references public.projects(id) on delete cascade,
  client_partner_id uuid references public.partners(id) on delete set null,
  number         text not null default '',
  kind           text not null default 'progress' check (kind in ('deposit', 'progress', 'final', 'credit_note')),
  -- draft → controlled (contrôle de l'administrateur, obligatoire avant l'émission) → sent → partially_paid / paid
  status         text not null default 'draft' check (status in ('draft', 'controlled', 'sent', 'partially_paid', 'paid', 'cancelled')),
  statement_id   uuid references public.progress_statements(id) on delete set null,
  issue_date     date,
  due_date       date,
  total_excl     numeric(14,2) not null default 0,
  total_vat      numeric(14,2) not null default 0,
  total_incl     numeric(14,2) not null default 0,
  paid_amount    numeric(14,2) not null default 0,
  reverse_charge boolean not null default false,
  -- Mentions légales reprises des paramètres du pays au moment de l'émission
  legal_mentions text not null default '',
  -- Justificatif du taux réduit (attestation du client)
  reduced_vat_document_id uuid references public.documents(id) on delete set null,
  structured_communication text not null default '',
  controlled_by  uuid references auth.users(id) on delete set null,
  controlled_at  timestamptz,
  sent_at        timestamptz,
  pdf_path       text,
  peppol_status  text not null default 'none' check (peppol_status in ('none', 'queued', 'sent', 'delivered', 'failed')),
  exported_at    timestamptz,
  notes          text not null default '',
  created_by     uuid references auth.users(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
drop trigger if exists invoices_updated on public.invoices;
create trigger invoices_updated before update on public.invoices for each row execute function public.set_updated_at();
select public.bf_project_table('invoices', 'can_see_invoicing', 'can_see_invoicing');
drop trigger if exists invoices_audit on public.invoices;
create trigger invoices_audit after insert or update or delete on public.invoices for each row execute function public.audit_row();

create table if not exists public.invoice_lines (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  project_id  uuid not null references public.projects(id) on delete cascade,
  invoice_id  uuid not null references public.invoices(id) on delete cascade,
  item_id     uuid references public.items(id) on delete set null,
  lot_id      uuid references public.lots(id) on delete set null,
  change_order_id uuid references public.change_orders(id) on delete set null,
  label       text not null,
  unit        text not null default 'pce',
  quantity    numeric(14,3) not null default 1,
  unit_price  numeric(14,4) not null default 0,
  -- Facturation par avancement : part du poste facturée par cette ligne, en %
  progress_pct numeric(5,2),
  vat_rate    numeric(5,2) not null default 21,
  position    integer not null default 0
);
select public.bf_project_table('invoice_lines', 'can_see_invoicing', 'can_see_invoicing');

create table if not exists public.payments (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations(id) on delete cascade,
  project_id   uuid not null references public.projects(id) on delete cascade,
  invoice_id   uuid references public.invoices(id) on delete cascade,
  supplier_invoice_id uuid,
  direction    text not null default 'in' check (direction in ('in', 'out')),
  paid_on      date not null default current_date,
  amount       numeric(14,2) not null,
  method       text not null default 'transfer',
  reference    text not null default '',
  validated_by uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now()
);
select public.bf_project_table('payments', 'can_see_invoicing', 'can_see_invoicing');
drop trigger if exists payments_audit on public.payments;
create trigger payments_audit after insert or update or delete on public.payments for each row execute function public.audit_row();

-- Factures et paiements vus par le client ; l'architecte et le maître d'œuvre voient les montants facturés (§ 2.7).
create or replace view public.portal_invoices with (security_barrier = true) as
select i.id, i.project_id, i.number, i.kind, i.status, i.issue_date, i.due_date, i.total_excl, i.total_vat, i.total_incl,
       i.paid_amount, (i.total_incl - i.paid_amount) as balance_due, i.pdf_path,
       (select max(p.paid_on) from public.payments p where p.invoice_id = i.id and p.direction = 'in') as last_payment_on
from public.invoices i
where i.status in ('sent', 'partially_paid', 'paid') and public.my_project_role(i.project_id) in ('client', 'architect', 'project_manager');

-- -----------------------------------------------------------------------------
-- Factures des sous-traitants et fournisseurs (§ 8.4, 8.5)
-- -----------------------------------------------------------------------------
create table if not exists public.supplier_invoices (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizations(id) on delete cascade,
  project_id     uuid references public.projects(id) on delete set null,    -- null : à attribuer à un chantier
  partner_id     uuid references public.partners(id) on delete set null,
  purchase_order_id uuid references public.purchase_orders(id) on delete set null,
  statement_id   uuid references public.progress_statements(id) on delete set null,
  kind           text not null default 'subcontractor' check (kind in ('subcontractor', 'materials', 'other')),
  number         text not null default '',
  source         text not null default 'upload' check (source in ('peppol', 'email', 'upload', 'manual')),
  invoice_date   date,
  due_date       date,
  total_excl     numeric(14,2) not null default 0,
  total_vat      numeric(14,2) not null default 0,
  total_incl     numeric(14,2) not null default 0,
  reverse_charge boolean not null default false,
  -- received → to_attribute (chantier incertain) → checked (comparée au bon de commande, aux avenants, à l'avancement)
  -- → approved (validée pour paiement par le gestionnaire) → paid ; disputed
  status         text not null default 'received' check (status in ('received', 'to_attribute', 'checked', 'approved', 'paid', 'disputed', 'cancelled')),
  -- Écarts relevés au contrôle : [{kind, expected, actual, note}]
  discrepancies  jsonb not null default '[]'::jsonb,
  -- Contrôle art. 30bis avant chaque paiement (la loi l'impose)
  compliance_checked_at timestamptz,
  compliance_ok  boolean,
  approved_by    uuid references auth.users(id) on delete set null,
  approved_at    timestamptz,
  paid_at        timestamptz,
  file_path      text,
  ubl_path       text,
  exported_at    timestamptz,      -- transmise à la comptabilité (intégration ou export)
  notes          text not null default '',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists supplier_invoices_project_idx on public.supplier_invoices(project_id);
create index if not exists supplier_invoices_org_idx on public.supplier_invoices(org_id, status);
drop trigger if exists supplier_invoices_updated on public.supplier_invoices;
create trigger supplier_invoices_updated before update on public.supplier_invoices for each row execute function public.set_updated_at();
select public.bf_enable_rls('supplier_invoices', 'can_see_costs', 'can_see_costs');
drop trigger if exists supplier_invoices_fill_org on public.supplier_invoices;
create trigger supplier_invoices_fill_org before insert or update on public.supplier_invoices for each row execute function public.bf_fill_org();
drop trigger if exists supplier_invoices_audit on public.supplier_invoices;
create trigger supplier_invoices_audit after insert or update or delete on public.supplier_invoices for each row execute function public.audit_row();

do $$ begin
  alter table public.payments add constraint payments_supplier_invoice_fk foreign key (supplier_invoice_id) references public.supplier_invoices(id) on delete cascade;
exception when duplicate_object then null; end $$;

-- Achats de matériaux pour les postes réalisés en interne (§ 8.7)
create table if not exists public.material_orders (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  project_id    uuid not null references public.projects(id) on delete cascade,
  item_id       uuid references public.items(id) on delete set null,
  supplier_partner_id uuid references public.partners(id) on delete set null,
  label         text not null,
  unit          text not null default 'pce',
  quantity      numeric(14,3) not null default 0,
  waste_pct     numeric(5,2) not null default 0,     -- pourcentage de chute
  unit_price    numeric(14,4) not null default 0,
  status        text not null default 'to_order' check (status in ('to_order', 'ordered', 'delivered', 'invoiced', 'cancelled')),
  ordered_at    date,
  delivered_at  date,
  supplier_invoice_id uuid references public.supplier_invoices(id) on delete set null,
  created_at    timestamptz not null default now()
);
select public.bf_project_table('material_orders', 'can_see_costs', 'can_edit_costs');

-- Transmissions Peppol (envoi et réception). L'envoi réel n'est pas branché : la file et le format UBL sont prêts.
create table if not exists public.peppol_transmissions (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  direction     text not null check (direction in ('out', 'in')),
  invoice_id    uuid references public.invoices(id) on delete set null,
  supplier_invoice_id uuid references public.supplier_invoices(id) on delete set null,
  counterpart_id text not null default '',
  status        text not null default 'queued' check (status in ('queued', 'sent', 'delivered', 'failed', 'received')),
  ubl_path      text,
  error         text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
select public.bf_enable_rls('peppol_transmissions', 'can_see_invoicing', 'can_see_invoicing');

-- -----------------------------------------------------------------------------
-- Vue financière du chantier (§ 8.1) : prix de vente, coûts engagés, marges.
-- security_invoker : chaque sous-requête suit la RLS de sa table. La marge complète suppose donc un
-- administrateur ou un comptable ; un conducteur voit les coûts mais pas les factures client.
-- -----------------------------------------------------------------------------
create or replace view public.project_financials with (security_invoker = true) as
select p.id as project_id, p.org_id,
       pt.sale_total as quote_total,
       coalesce((select sum(co.sale_amount) from public.change_orders co where co.project_id = p.id and co.status in ('validated', 'executed')), 0)::numeric(14,2) as change_orders_sale,
       pt.cost_total as budget_cost,
       coalesce((select sum(co.cost_amount) from public.change_orders co where co.project_id = p.id and co.status in ('validated', 'executed')), 0)::numeric(14,2) as change_orders_cost,
       coalesce((select sum(po.amount) from public.purchase_orders po where po.project_id = p.id and po.kind <> 'materials' and po.status in ('sent', 'accepted')), 0)::numeric(14,2) as committed_subcontractors,
       coalesce((select sum(mo.quantity * (1 + mo.waste_pct / 100) * mo.unit_price) from public.material_orders mo where mo.project_id = p.id and mo.status in ('ordered', 'delivered', 'invoiced')), 0)::numeric(14,2) as committed_materials,
       coalesce((select sum(extract(epoch from (coalesce(a.check_out, a.check_in) - a.check_in)) / 3600 * coalesce(a.hourly_cost, 0)) from public.attendance a where a.project_id = p.id and a.partner_id is null), 0)::numeric(14,2) as committed_labor,
       coalesce((select sum(si.total_excl) from public.supplier_invoices si where si.project_id = p.id and si.status not in ('cancelled', 'disputed')), 0)::numeric(14,2) as supplier_invoiced,
       coalesce((select sum(i.total_excl) from public.invoices i where i.project_id = p.id and i.status in ('sent', 'partially_paid', 'paid')), 0)::numeric(14,2) as invoiced_excl,
       coalesce((select sum(i.paid_amount) from public.invoices i where i.project_id = p.id and i.status in ('sent', 'partially_paid', 'paid')), 0)::numeric(14,2) as collected_incl
from public.projects p
join public.project_totals pt on pt.project_id = p.id;
comment on view public.project_financials is 'Prix de vente = quote_total + change_orders_sale. Marge prévue = prix de vente − (budget_cost + change_orders_cost). Marge réelle = prix de vente − (committed_subcontractors + committed_materials + committed_labor).';

-- -----------------------------------------------------------------------------
-- Messagerie par chantier et par lot (§ 9.1)
-- -----------------------------------------------------------------------------
create table if not exists public.messages (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  project_id    uuid not null references public.projects(id) on delete cascade,
  lot_id        uuid references public.lots(id) on delete set null,
  -- Fil : general (interne + intervenants du lot), client_questions (rubrique du client), internal (personnel interne seul),
  -- ou un fil privé avec un intervenant (member_id)
  thread        text not null default 'general',
  member_id     uuid references public.project_members(id) on delete set null,
  author_id     uuid references auth.users(id) on delete set null,
  author_member_id uuid references public.project_members(id) on delete set null,
  author_name   text not null default '',
  body          text not null,
  attachments   jsonb not null default '[]'::jsonb,     -- [{document_id, title}]
  source        text not null default 'app' check (source in ('app', 'whatsapp', 'email')),
  created_at    timestamptz not null default now()
);
create index if not exists messages_thread_idx on public.messages(project_id, thread, created_at);
select public.bf_project_table('messages', 'is_org_staff', 'is_org_staff');
-- Un intervenant lit et écrit dans les fils qui le concernent : son fil privé, la rubrique du client s'il est client,
-- le fil général de ses lots. Jamais le fil interne.
drop policy if exists messages_member_select on public.messages;
create policy messages_member_select on public.messages for select to authenticated using (
  thread <> 'internal' and (
    member_id in (select id from public.my_project_memberships(project_id))
    or (thread = 'client_questions' and public.my_project_role(project_id) = 'client')
    or (thread = 'general' and (lot_id is null or lot_id in (select public.my_lot_ids(project_id))) and public.my_project_role(project_id) in ('architect', 'project_manager', 'subcontractor', 'coordinator', 'engineer'))));
drop policy if exists messages_member_insert on public.messages;
create policy messages_member_insert on public.messages for insert to authenticated with check (
  author_id = auth.uid() and thread <> 'internal' and (
    member_id in (select id from public.my_project_memberships(project_id))
    or (thread = 'client_questions' and public.my_project_role(project_id) = 'client')
    or (thread = 'general' and (lot_id is null or lot_id in (select public.my_lot_ids(project_id))) and public.my_project_role(project_id) in ('architect', 'project_manager', 'subcontractor', 'coordinator', 'engineer'))));

-- Notifications et tâches en attente (§ 9.4) : visibles en permanence chez la personne concernée
create table if not exists public.notifications (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  project_id  uuid references public.projects(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  kind        text not null default 'info',
  title       text not null,
  body        text not null default '',
  href        text not null default '',
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications(user_id, read_at);
alter table public.notifications enable row level security;
drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications for select to authenticated using (user_id = auth.uid());
drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists notifications_insert on public.notifications;
create policy notifications_insert on public.notifications for insert to authenticated with check (public.is_org_staff(org_id));

create table if not exists public.tasks (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  project_id    uuid references public.projects(id) on delete cascade,
  title         text not null,
  detail        text not null default '',
  assignee_id   uuid references auth.users(id) on delete set null,
  assignee_member_id uuid references public.project_members(id) on delete set null,
  assignee_role public.org_role,
  due_date      date,
  priority      text not null default 'normal' check (priority in ('low', 'normal', 'high', 'critical')),
  status        text not null default 'open' check (status in ('open', 'done', 'cancelled')),
  origin        text not null default 'manual',     -- manual, meeting, validation, reserve, tender, loge_request…
  ref_type      text,
  ref_id        uuid,
  done_at       timestamptz,
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now()
);
create index if not exists tasks_org_idx on public.tasks(org_id, status);
select public.bf_enable_rls('tasks', 'is_org_staff', 'is_org_staff');
drop trigger if exists tasks_fill_org on public.tasks;
create trigger tasks_fill_org before insert or update on public.tasks for each row execute function public.bf_fill_org();
drop policy if exists tasks_assignee_select on public.tasks;
create policy tasks_assignee_select on public.tasks for select to authenticated using (assignee_id = auth.uid());
drop policy if exists tasks_assignee_update on public.tasks;
create policy tasks_assignee_update on public.tasks for update to authenticated using (assignee_id = auth.uid()) with check (assignee_id = auth.uid());

-- PV de réunion de chantier (§ 9.6) : chaque action devient une tâche assignée, avec échéance
create table if not exists public.meeting_minutes (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  project_id    uuid not null references public.projects(id) on delete cascade,
  number        integer not null default 1,
  meeting_date  date not null default current_date,
  attendees     jsonb not null default '[]'::jsonb,     -- [{name, company, present}]
  decisions     jsonb not null default '[]'::jsonb,     -- [{text}]
  actions       jsonb not null default '[]'::jsonb,     -- [{text, assignee_member_id, assignee_id, due_date, task_id}]
  status        text not null default 'draft' check (status in ('draft', 'published')),
  pdf_path      text,
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now()
);
select public.bf_project_table('meeting_minutes');

-- -----------------------------------------------------------------------------
-- Espace client : choix des finitions (§ 10.2) et dossier de fin de chantier (§ 10.4)
-- -----------------------------------------------------------------------------
create table if not exists public.finish_choices (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  project_id    uuid not null references public.projects(id) on delete cascade,
  item_id       uuid references public.items(id) on delete set null,
  title         text not null,
  description   text not null default '',
  -- Date limite calculée à partir du planning, pour que les commandes partent à temps
  deadline      date,
  status        text not null default 'draft' check (status in ('draft', 'published', 'chosen', 'confirmed', 'cancelled')),
  chosen_option_id uuid,
  chosen_at     timestamptz,
  chosen_by_name text not null default '',
  change_order_id uuid references public.change_orders(id) on delete set null,
  position      integer not null default 0,
  created_at    timestamptz not null default now()
);
select public.bf_project_table('finish_choices');

create table if not exists public.finish_options (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  project_id    uuid not null references public.projects(id) on delete cascade,
  choice_id     uuid not null references public.finish_choices(id) on delete cascade,
  label         text not null,
  description   text not null default '',
  photo_path    text,
  is_included   boolean not null default false,     -- l'option prévue au devis
  price_delta   numeric(14,2) not null default 0,   -- écart de prix HT par rapport à l'option incluse
  position      integer not null default 0
);
select public.bf_project_table('finish_options');

create or replace view public.portal_finish_choices with (security_barrier = true) as
select fc.id, fc.project_id, fc.title, fc.description, fc.deadline, fc.status, fc.chosen_option_id, fc.chosen_at, fc.position,
       (select coalesce(jsonb_agg(jsonb_build_object('id', fo.id, 'label', fo.label, 'description', fo.description, 'photo_path', fo.photo_path,
                 'is_included', fo.is_included, 'price_delta', fo.price_delta) order by fo.position), '[]'::jsonb)
        from public.finish_options fo where fo.choice_id = fc.id) as options
from public.finish_choices fc
where fc.status <> 'draft' and public.my_project_role(fc.project_id) in ('client', 'architect', 'project_manager');

-- Dossier de fin de chantier : DIU, attestations, fiches techniques, garanties, informations PEB.
-- Rien n'est remis au client sans validation, élément par élément.
create table if not exists public.handover_items (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  project_id    uuid not null references public.projects(id) on delete cascade,
  category      text not null check (category in ('diu', 'attestation', 'technical_sheet', 'warranty', 'peb', 'plan', 'other')),
  title         text not null,
  document_id   uuid references public.documents(id) on delete set null,
  lot_id        uuid references public.lots(id) on delete set null,
  contributor_member_id uuid references public.project_members(id) on delete set null,     -- coordinateur sécurité-santé…
  status        text not null default 'missing' check (status in ('missing', 'to_validate', 'validated', 'released')),
  validated_by  uuid references auth.users(id) on delete set null,
  validated_at  timestamptz,
  released_at   timestamptz,
  position      integer not null default 0,
  created_at    timestamptz not null default now()
);
select public.bf_project_table('handover_items');

create or replace view public.portal_handover with (security_barrier = true) as
select h.id, h.project_id, h.category, h.title, h.released_at, d.file_path, d.mime_type
from public.handover_items h
left join public.documents d on d.id = h.document_id
where h.status = 'released' and public.my_project_role(h.project_id) = 'client';

-- -----------------------------------------------------------------------------
-- Évaluation des sous-traitants (§ 10.5) : note interne, visible de l'entrepreneur seul.
-- Les poids se règlent dans organizations.settings->'rating_weights'. La note calculée est
-- écrite ici par le module qui la calcule ; l'historique des critères reste lisible.
-- -----------------------------------------------------------------------------
create table if not exists public.partner_ratings (
  partner_id     uuid primary key references public.partners(id) on delete cascade,
  org_id         uuid not null references public.organizations(id) on delete cascade,
  reactivity     numeric(5,2),     -- taux de réponse, remises en retard
  price_level    numeric(5,2),     -- écart moyen avec les autres offres et le prix de vente
  punctuality    numeric(5,2),     -- confirmations, retards signalés, glissements
  quality        numeric(5,2),     -- nombre de réserves et délai de levée
  compliance     numeric(5,2),     -- documents fournis à temps
  score          numeric(5,2),
  detail         jsonb not null default '{}'::jsonb,
  computed_at    timestamptz not null default now()
);
select public.bf_enable_rls('partner_ratings', 'can_see_costs', 'can_edit_costs');

-- Inscription spontanée d'un sous-traitant (§ 10.6) : arrive en partners.status = 'pending' par une fonction token_*
-- ou un formulaire public du module portail ; l'entrepreneur valide avant l'entrée dans sa base.
