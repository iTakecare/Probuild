-- =============================================================================
-- BuildFlow v2 — FINANCES : facture électronique Peppol et export comptable (§ 8.5, 8.8)
--   1. finance_settings      : réglages comptables (journaux, comptes, codes TVA) et point d'accès Peppol, par entreprise
--   2. peppol_transmissions  : le fichier UBL préparé est gardé en base (lisible par qui voit la facturation seulement) ;
--                              la table ne s'écrit plus que par les fonctions ci-dessous
--   3. finances_queue_peppol / finances_unqueue_peppol : préparer une facture émise pour Peppol, ou la retirer de la file
--      finances_peppol_result : réservé au service qui transmettra (point d'accès agréé) — rien n'est transmis d'ici
--   4. accounting_exports    : trace de chaque export comptable ; finances_log_export date les pièces exportées
-- Aucune colonne existante n'est renommée ni retirée. Rejouable.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Réglages comptables et Peppol de l'entreprise
-- -----------------------------------------------------------------------------
create table if not exists public.finance_settings (
  org_id      uuid primary key references public.organizations(id) on delete cascade,
  -- Journaux, comptes généraux, codes TVA, premier mois de l'exercice, adresses d'import du logiciel comptable
  accounting  jsonb not null default '{}'::jsonb,
  -- Point d'accès Peppol choisi et identifiant de l'entreprise sur le réseau (aucun secret ici : la clé se pose côté serveur)
  peppol      jsonb not null default '{}'::jsonb,
  updated_by  uuid references auth.users(id) on delete set null,
  updated_at  timestamptz not null default now()
);
select public.bf_enable_rls('finance_settings', 'can_see_invoicing', 'can_see_invoicing');
comment on table public.finance_settings is 'Réglages du module Finances par entreprise : export comptable et Peppol. Lus et écrits par qui voit la facturation (administrateur, comptable).';

create or replace function public.finances_settings_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if exists (select 1 from public.organizations o where o.id = old.org_id) then
      perform public.audit(old.org_id, null, 'finance_settings_deleted', 'finance_settings', old.org_id, to_jsonb(old), null);
    end if;
    return old;
  end if;
  if jsonb_typeof(new.accounting) <> 'object' or jsonb_typeof(new.peppol) <> 'object' then
    raise exception 'Réglages invalides' using errcode = '22023';
  end if;
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  new.updated_at := now();
  if tg_op = 'INSERT' then
    perform public.audit(new.org_id, null, 'finance_settings_created', 'finance_settings', new.org_id, null, jsonb_build_object('accounting', new.accounting, 'peppol', new.peppol));
  elsif (new.accounting, new.peppol) is distinct from (old.accounting, old.peppol) then
    perform public.audit(new.org_id, null, 'finance_settings_updated', 'finance_settings', new.org_id,
                         jsonb_build_object('accounting', old.accounting, 'peppol', old.peppol), jsonb_build_object('accounting', new.accounting, 'peppol', new.peppol));
  end if;
  return new;
end $$;
comment on function public.finances_settings_stamp() is '[interne] Trigger : auteur, date et trace de chaque changement des réglages comptables.';
drop trigger if exists finance_settings_stamp on public.finance_settings;
create trigger finance_settings_stamp before insert or update or delete on public.finance_settings for each row execute function public.finances_settings_stamp();

-- -----------------------------------------------------------------------------
-- 2. Transmissions Peppol : colonnes ajoutées, écriture réservée aux fonctions
-- -----------------------------------------------------------------------------
alter table public.peppol_transmissions add column if not exists document_number text not null default '';
-- Le fichier UBL lui-même : pas dans le bucket des chantiers, que tout le personnel de bureau peut lire.
alter table public.peppol_transmissions add column if not exists ubl_xml text;
alter table public.peppol_transmissions add column if not exists provider text not null default '';
alter table public.peppol_transmissions add column if not exists provider_ref text not null default '';
alter table public.peppol_transmissions add column if not exists prepared_by uuid references auth.users(id) on delete set null;
alter table public.peppol_transmissions add column if not exists sent_at timestamptz;
create index if not exists peppol_transmissions_invoice_idx on public.peppol_transmissions(invoice_id);
create index if not exists peppol_transmissions_queue_idx on public.peppol_transmissions(status, created_at) where status = 'queued';

create or replace function public.finances_peppol_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.finances_guard_open() then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    -- Cascade depuis l'entreprise : on laisse faire.
    if not exists (select 1 from public.organizations o where o.id = old.org_id) then return old; end if;
  elsif tg_op = 'UPDATE' then
    -- Facture supprimée : la référence se vide d'elle-même (on delete set null).
    if (to_jsonb(new) - 'invoice_id' - 'supplier_invoice_id' - 'prepared_by' - 'updated_at') = (to_jsonb(old) - 'invoice_id' - 'supplier_invoice_id' - 'prepared_by' - 'updated_at') then return new; end if;
  end if;
  raise exception 'Une transmission Peppol ne s''écrit que par les fonctions du module Finances' using errcode = '42501';
end $$;
comment on function public.finances_peppol_guard() is '[interne] Trigger : personne ne marque à la main une facture « transmise » ; seules les fonctions finances_* et le service écrivent.';
drop trigger if exists peppol_transmissions_guard on public.peppol_transmissions;
create trigger peppol_transmissions_guard before insert or update or delete on public.peppol_transmissions for each row execute function public.finances_peppol_guard();
drop trigger if exists peppol_transmissions_updated on public.peppol_transmissions;
create trigger peppol_transmissions_updated before update on public.peppol_transmissions for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. Préparer une facture pour Peppol (« prête à transmettre »), la retirer, noter le résultat d'un envoi
-- -----------------------------------------------------------------------------
create or replace function public.finances_queue_peppol(p_invoice uuid, p_ubl text, p_counterpart text)
returns public.peppol_transmissions language plpgsql security definer set search_path = public as $$
declare
  v public.invoices;
  t public.peppol_transmissions;
  v_provider text;
begin
  select * into v from public.invoices where id = p_invoice for update;
  if not found then raise exception 'Facture introuvable' using errcode = 'P0002'; end if;
  if not coalesce(public.can_see_invoicing(v.org_id), false) then raise exception 'Accès refusé' using errcode = '42501'; end if;
  if v.number = '' or v.status not in ('sent', 'partially_paid', 'paid', 'cancelled') then
    raise exception 'Seule une facture émise se prépare pour Peppol' using errcode = '22023';
  end if;
  if coalesce(p_counterpart, '') !~ '^[0-9]{4}:[^[:space:]]+$' then
    raise exception 'Identifiant Peppol du client manquant (schéma:numéro, par exemple 0208:0123456749)' using errcode = '22023';
  end if;
  if coalesce(p_ubl, '') = '' or length(p_ubl) > 2000000 or position('<cbc:ID>' || v.number || '</cbc:ID>' in p_ubl) = 0
     or position('urn:fdc:peppol.eu:2017:poacc:billing:3.0' in p_ubl) = 0 then
    raise exception 'Le fichier UBL ne correspond pas à cette facture' using errcode = '22023';
  end if;
  if exists (select 1 from public.peppol_transmissions x where x.invoice_id = v.id and x.direction = 'out' and x.status in ('sent', 'delivered')) then
    raise exception 'Cette facture a déjà été transmise sur Peppol' using errcode = '22023';
  end if;
  select coalesce(nullif(s.peppol ->> 'provider', ''), '') into v_provider from public.finance_settings s where s.org_id = v.org_id;

  perform set_config('buildflow.finances', '1', true);
  select * into t from public.peppol_transmissions x where x.invoice_id = v.id and x.direction = 'out' and x.status in ('queued', 'failed') order by x.created_at desc limit 1 for update;
  if found then
    update public.peppol_transmissions set status = 'queued', ubl_xml = p_ubl, counterpart_id = p_counterpart, document_number = v.number, provider = coalesce(v_provider, ''), error = '', prepared_by = auth.uid()
    where id = t.id returning * into t;
  else
    insert into public.peppol_transmissions (org_id, direction, invoice_id, counterpart_id, status, document_number, ubl_xml, provider, prepared_by)
    values (v.org_id, 'out', v.id, p_counterpart, 'queued', v.number, p_ubl, coalesce(v_provider, ''), auth.uid())
    returning * into t;
  end if;
  update public.invoices set peppol_status = 'queued' where id = v.id;
  perform set_config('buildflow.finances', '', true);
  perform public.audit(v.org_id, v.project_id, 'peppol_prepared', 'invoices', v.id, null, jsonb_build_object('number', v.number, 'counterpart', p_counterpart, 'transmission', t.id));
  return t;
end $$;
comment on function public.finances_queue_peppol(uuid, text, text) is 'Garde le fichier UBL d''une facture émise et la place dans la file Peppol (statut queued : prête à transmettre). Ne transmet rien. Réservée à qui voit la facturation.';

create or replace function public.finances_unqueue_peppol(p_transmission uuid)
returns void language plpgsql security definer set search_path = public as $$
declare t public.peppol_transmissions;
begin
  select * into t from public.peppol_transmissions where id = p_transmission for update;
  if not found then raise exception 'Transmission introuvable' using errcode = 'P0002'; end if;
  if not coalesce(public.can_see_invoicing(t.org_id), false) then raise exception 'Accès refusé' using errcode = '42501'; end if;
  if t.direction <> 'out' or t.status not in ('queued', 'failed') then raise exception 'Seule une facture en attente se retire de la file Peppol' using errcode = '22023'; end if;
  perform set_config('buildflow.finances', '1', true);
  delete from public.peppol_transmissions where id = t.id;
  update public.invoices set peppol_status = 'none' where id = t.invoice_id and peppol_status in ('queued', 'failed');
  perform set_config('buildflow.finances', '', true);
  perform public.audit(t.org_id, null, 'peppol_withdrawn', 'invoices', t.invoice_id, jsonb_build_object('number', t.document_number, 'transmission', t.id), null);
end $$;
comment on function public.finances_unqueue_peppol(uuid) is 'Retire de la file Peppol une facture qui n''a pas encore été transmise.';

create or replace function public.finances_peppol_result(p_transmission uuid, p_status text, p_provider text default '', p_provider_ref text default '', p_error text default '')
returns public.peppol_transmissions language plpgsql security definer set search_path = public as $$
declare t public.peppol_transmissions;
begin
  if not public.is_service_context() then raise exception 'Réservé au service de transmission' using errcode = '42501'; end if;
  if p_status not in ('sent', 'delivered', 'failed') then raise exception 'Statut inconnu' using errcode = '22023'; end if;
  perform set_config('buildflow.finances', '1', true);
  update public.peppol_transmissions
  set status = p_status, provider = coalesce(nullif(p_provider, ''), provider), provider_ref = coalesce(nullif(p_provider_ref, ''), provider_ref),
      error = case when p_status = 'failed' then left(coalesce(p_error, ''), 1000) else '' end,
      sent_at = case when p_status in ('sent', 'delivered') then coalesce(sent_at, now()) else sent_at end
  where id = p_transmission and direction = 'out' returning * into t;
  if not found then raise exception 'Transmission introuvable' using errcode = 'P0002'; end if;
  update public.invoices set peppol_status = p_status where id = t.invoice_id;
  perform set_config('buildflow.finances', '', true);
  perform public.audit(t.org_id, null, 'peppol_' || p_status, 'invoices', t.invoice_id, null, jsonb_build_object('number', t.document_number, 'provider', t.provider, 'reference', t.provider_ref, 'error', t.error), 'system', 'peppol');
  return t;
end $$;
comment on function public.finances_peppol_result(uuid, text, text, text, text) is '[service] Résultat d''un envoi par le point d''accès Peppol : sent, delivered ou failed. Appelée par le service de transmission, jamais par l''application.';
revoke all on function public.finances_peppol_result(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.finances_peppol_result(uuid, text, text, text, text) to service_role;
revoke execute on function public.finances_queue_peppol(uuid, text, text) from public, anon;
revoke execute on function public.finances_unqueue_peppol(uuid) from public, anon;
grant execute on function public.finances_queue_peppol(uuid, text, text) to authenticated;
grant execute on function public.finances_unqueue_peppol(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Trace des exports comptables
-- -----------------------------------------------------------------------------
create table if not exists public.accounting_exports (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.organizations(id) on delete cascade,
  format          text not null check (format in ('summary_csv', 'entries_csv', 'winbooks', 'winauditor_ubl')),
  period_from     date not null,
  period_to       date not null,
  sales_count     integer not null default 0,
  purchases_count integer not null default 0,
  created_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now()
);
create index if not exists accounting_exports_org_idx on public.accounting_exports(org_id, created_at desc);
alter table public.accounting_exports enable row level security;
drop policy if exists accounting_exports_select on public.accounting_exports;
create policy accounting_exports_select on public.accounting_exports for select to authenticated using (public.can_see_invoicing(org_id));
-- Pas de policy d'écriture : la table n'est remplie que par finances_log_export().
revoke insert, update, delete on public.accounting_exports from anon, authenticated;
comment on table public.accounting_exports is 'Journal des exports comptables : qui a sorti quelle période, dans quel format.';

create or replace function public.finances_log_export(p_org uuid, p_format text, p_from date, p_to date, p_invoices uuid[] default '{}', p_supplier_invoices uuid[] default '{}')
returns public.accounting_exports language plpgsql security definer set search_path = public as $$
declare
  e public.accounting_exports;
  v_sales integer;
  v_purchases integer;
begin
  if not coalesce(public.can_see_invoicing(p_org), false) then raise exception 'Accès refusé' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Période invalide' using errcode = '22023'; end if;
  if p_format not in ('summary_csv', 'entries_csv', 'winbooks', 'winauditor_ubl') then raise exception 'Format inconnu' using errcode = '22023'; end if;
  select count(*) into v_sales from public.invoices i where i.org_id = p_org and i.id = any(coalesce(p_invoices, '{}'::uuid[])) and i.number <> '';
  select count(*) into v_purchases from public.supplier_invoices s where s.org_id = p_org and s.id = any(coalesce(p_supplier_invoices, '{}'::uuid[]));
  perform set_config('buildflow.finances', '1', true);
  -- Seule la première sortie date la pièce : un nouvel export de la même période ne la réécrit pas.
  update public.invoices set exported_at = now() where org_id = p_org and id = any(coalesce(p_invoices, '{}'::uuid[])) and number <> '' and exported_at is null;
  update public.supplier_invoices set exported_at = now() where org_id = p_org and id = any(coalesce(p_supplier_invoices, '{}'::uuid[])) and exported_at is null;
  perform set_config('buildflow.finances', '', true);
  insert into public.accounting_exports (org_id, format, period_from, period_to, sales_count, purchases_count, created_by)
  values (p_org, p_format, p_from, p_to, v_sales, v_purchases, auth.uid()) returning * into e;
  perform public.audit(p_org, null, 'accounting_export', 'accounting_exports', e.id, null, jsonb_build_object('format', p_format, 'from', p_from, 'to', p_to, 'sales', v_sales, 'purchases', v_purchases));
  return e;
end $$;
comment on function public.finances_log_export(uuid, text, date, date, uuid[], uuid[]) is 'Note un export comptable et date les factures exportées (invoices.exported_at, supplier_invoices.exported_at). Réservée à qui voit la facturation.';
revoke execute on function public.finances_log_export(uuid, text, date, date, uuid[], uuid[]) from public, anon;
grant execute on function public.finances_log_export(uuid, text, date, date, uuid[], uuid[]) to authenticated;

notify pgrst, 'reload schema';
