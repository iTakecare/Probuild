-- =============================================================================
-- BuildFlow v2 — 03 : DEVIS, DOCUMENTS ET PLANS
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Fichiers : bucket privé « chantiers », chemin <org_id>/<project_id ou _org>/<dossier>/<fichier>
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('chantiers', 'chantiers', false) on conflict (id) do nothing;

-- Premier segment du chemin = entreprise propriétaire.
create or replace function public.storage_org(p_name text)
returns uuid language plpgsql immutable as $$
begin
  return split_part(p_name, '/', 1)::uuid;
exception when others then
  return null;
end $$;

drop policy if exists chantiers_staff_read on storage.objects;
create policy chantiers_staff_read on storage.objects for select to authenticated
  using (bucket_id = 'chantiers' and public.is_org_staff(public.storage_org(name)));
drop policy if exists chantiers_staff_insert on storage.objects;
create policy chantiers_staff_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'chantiers' and public.is_org_staff(public.storage_org(name)));
drop policy if exists chantiers_staff_update on storage.objects;
create policy chantiers_staff_update on storage.objects for update to authenticated
  using (bucket_id = 'chantiers' and public.is_org_staff(public.storage_org(name)));
drop policy if exists chantiers_staff_delete on storage.objects;
create policy chantiers_staff_delete on storage.objects for delete to authenticated
  using (bucket_id = 'chantiers' and public.can_edit_org(public.storage_org(name)));

-- -----------------------------------------------------------------------------
-- Documents du chantier : photos, plans, pièces, rapports (§ 1.4 « capturer une fois »)
-- -----------------------------------------------------------------------------
create table if not exists public.documents (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.organizations(id) on delete cascade,
  project_id    uuid references public.projects(id) on delete cascade,
  lot_id        uuid references public.lots(id) on delete set null,
  item_id       uuid references public.items(id) on delete set null,
  partner_id    uuid references public.partners(id) on delete set null,
  -- photo, video, plan, quote_source (métré ou cahier des charges d'architecte), contract, spec, invoice,
  -- compliance, report, technical_sheet, warranty, attestation, peb, pv, other
  category      text not null default 'other',
  title         text not null default '',
  comment       text not null default '',          -- commentaire écrit ou dicté sur la photo (§ 1.5)
  file_path     text not null,                     -- chemin dans le bucket « chantiers »
  mime_type     text not null default '',
  size_bytes    bigint,
  taken_at      timestamptz,
  latitude      numeric(9,6),
  longitude     numeric(9,6),
  room          text not null default '',
  -- Rattachement libre à un objet d'un module : journal_entry, reserve, tender, change_order, reception…
  ref_type      text,
  ref_id        uuid,
  -- Visibilité hors personnel interne : rôles de chantier autorisés, et ouverture au client élément par élément (§ 10.4)
  visible_to    public.project_role[] not null default '{}',
  client_visible boolean not null default false,
  uploaded_by   uuid references auth.users(id) on delete set null,
  uploaded_by_member uuid references public.project_members(id) on delete set null,
  created_at    timestamptz not null default now()
);
create index if not exists documents_ref_idx on public.documents(ref_type, ref_id);
create index if not exists documents_project_cat_idx on public.documents(project_id, category);
select public.bf_enable_rls('documents');
drop trigger if exists documents_fill_org on public.documents;
create trigger documents_fill_org before insert or update on public.documents for each row execute function public.bf_fill_org();

-- Documents visibles par un intervenant : ceux ouverts à son rôle, ceux de ses lots, ou les siens.
create or replace view public.portal_documents with (security_barrier = true) as
select d.id, d.project_id, d.lot_id, d.item_id, d.category, d.title, d.comment, d.file_path, d.mime_type, d.size_bytes,
       d.taken_at, d.room, d.ref_type, d.ref_id, d.created_at
from public.documents d
where d.project_id is not null and (
      (public.my_project_role(d.project_id) = any (d.visible_to))
   or (public.my_project_role(d.project_id) = 'client' and d.client_visible)
   or (d.uploaded_by = auth.uid())
   or (d.lot_id in (select public.my_lot_ids(d.project_id)) and d.category in ('plan', 'spec', 'photo')));

-- -----------------------------------------------------------------------------
-- Plans : versions et annotations directes (§ 3.6)
-- -----------------------------------------------------------------------------
create table if not exists public.plans (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  project_id  uuid not null references public.projects(id) on delete cascade,
  lot_id      uuid references public.lots(id) on delete set null,
  title       text not null,
  discipline  text not null default '',     -- architecture, stabilité, techniques spéciales…
  visible_to  public.project_role[] not null default '{architect,project_manager,subcontractor,coordinator,engineer}',
  created_at  timestamptz not null default now()
);
select public.bf_project_table('plans');

create table if not exists public.plan_versions (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations(id) on delete cascade,
  project_id   uuid not null references public.projects(id) on delete cascade,
  plan_id      uuid not null references public.plans(id) on delete cascade,
  index_label  text not null default 'A',     -- indice du plan
  file_path    text not null,
  format       text not null default 'pdf',   -- pdf, image, dwg, ifc (annotation sur une vue exportée en PDF)
  version_date date not null default current_date,
  author       text not null default '',
  status       text not null default 'current' check (status in ('draft', 'current', 'superseded')),
  published_by uuid references auth.users(id) on delete set null,
  published_by_member uuid references public.project_members(id) on delete set null,
  created_at   timestamptz not null default now()
);
select public.bf_project_table('plan_versions');

create table if not exists public.plan_annotations (
  id               uuid primary key default gen_random_uuid(),
  org_id           uuid not null references public.organizations(id) on delete cascade,
  project_id       uuid not null references public.projects(id) on delete cascade,
  plan_version_id  uuid not null references public.plan_versions(id) on delete cascade,
  page             integer not null default 1,
  x                numeric(7,4) not null,     -- position relative 0..1
  y                numeric(7,4) not null,
  kind             text not null default 'question' check (kind in ('question', 'reserve', 'task', 'photo', 'note')),
  body             text not null default '',
  assigned_member_id uuid references public.project_members(id) on delete set null,
  status           text not null default 'open' check (status in ('open', 'answered', 'closed')),
  ref_type         text,
  ref_id           uuid,
  created_by       uuid references auth.users(id) on delete set null,
  created_by_member uuid references public.project_members(id) on delete set null,
  created_at       timestamptz not null default now()
);
select public.bf_project_table('plan_annotations');

-- -----------------------------------------------------------------------------
-- Devis client : photographies numérotées et versionnées de la structure du chantier (§ 3.2)
-- -----------------------------------------------------------------------------
create table if not exists public.quotes (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null references public.organizations(id) on delete cascade,
  project_id     uuid not null references public.projects(id) on delete cascade,
  number         text not null default '',
  version        integer not null default 1,
  title          text not null default '',
  status         text not null default 'draft' check (status in ('draft', 'sent', 'accepted', 'refused', 'superseded')),
  -- detail : postes et sous-postes ; by_lot : un total par lot (le détail interne reste complet)
  presentation   text not null default 'detail' check (presentation in ('detail', 'by_lot')),
  nomenclature   text not null default 'house' check (nomenclature in ('house', 'cctb')),
  intro          text not null default '',
  conditions     text not null default '',
  valid_until    date,
  total_excl     numeric(14,2) not null default 0,
  total_vat      numeric(14,2) not null default 0,
  total_incl     numeric(14,2) not null default 0,
  -- Photographie des lots et postes au moment de l'envoi : ce que le client a reçu, non modifiable ensuite
  snapshot       jsonb,
  sent_at        timestamptz,
  sent_by        uuid references auth.users(id) on delete set null,
  accepted_at    timestamptz,
  accepted_by_name text not null default '',
  refused_reason text not null default '',
  pdf_path       text,
  created_by     uuid references auth.users(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
drop trigger if exists quotes_updated on public.quotes;
create trigger quotes_updated before update on public.quotes for each row execute function public.set_updated_at();
select public.bf_project_table('quotes');
drop trigger if exists quotes_audit on public.quotes;
create trigger quotes_audit after insert or update or delete on public.quotes for each row execute function public.audit_row();

-- Devis envoyés, vus par le client, l'architecte et le maître d'œuvre (jamais les brouillons).
create or replace view public.portal_quotes with (security_barrier = true) as
select q.id, q.project_id, q.number, q.version, q.title, q.status, q.presentation, q.intro, q.conditions, q.valid_until,
       q.total_excl, q.total_vat, q.total_incl, q.snapshot, q.sent_at, q.accepted_at, q.pdf_path
from public.quotes q
where q.status <> 'draft' and public.my_project_role(q.project_id) in ('client', 'architect', 'project_manager');

-- -----------------------------------------------------------------------------
-- Import d'un métré ou d'un cahier des charges d'architecte (§ 3.5)
-- -----------------------------------------------------------------------------
create table if not exists public.quote_imports (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations(id) on delete cascade,
  project_id   uuid not null references public.projects(id) on delete cascade,
  document_id  uuid references public.documents(id) on delete set null,
  file_name    text not null default '',
  status       text not null default 'parsed' check (status in ('uploaded', 'parsed', 'validated', 'cancelled')),
  -- Lignes extraites : [{ref, label, unit, quantity, description, lot, issues:[…], library_item_id, unit_price}]
  rows         jsonb not null default '[]'::jsonb,
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  validated_at timestamptz
);
select public.bf_project_table('quote_imports', 'is_org_staff', 'can_edit_costs');
