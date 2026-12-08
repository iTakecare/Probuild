-- =============================================================================
-- BuildFlow v2 — socle : suppression d'un chantier.
--   1. Seul un administrateur de l'entreprise supprime un chantier (c'était ouvert à qui écrit dans les chantiers).
--   2. Un chantier qui porte des pièces comptables (facture émise, facture reçue validée pour paiement) ne se supprime
--      pas : il se passe en « Annulé ». La règle tient par un trigger, quel que soit le chemin de la suppression.
--   3. project_delete_summary() : ce que la suppression emporte, à montrer avant de confirmer.
--   4. project_delete()         : la suppression elle-même, confirmée par le nom du chantier ; rend les fichiers à retirer
--      du stockage (le client les retire ensuite : la base ne touche pas aux fichiers).
-- Rien n'est supprimé par cette migration.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Pièces comptables qui retiennent un chantier
-- -----------------------------------------------------------------------------
create or replace function public.bf_project_delete_blockers(p_project uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'issued_invoices', nullif((select count(*) from public.invoices i
                                where i.project_id = p_project and (i.status not in ('draft', 'controlled') or coalesce(i.number, '') <> '')), 0),
    'approved_supplier_invoices', nullif((select count(*) from public.supplier_invoices s
                                           where s.project_id = p_project and s.status in ('approved', 'paid')), 0)
  ));
$$;
comment on function public.bf_project_delete_blockers(uuid) is '[interne] Pièces comptables qui empêchent de supprimer un chantier : factures émises, factures reçues validées pour paiement.';

-- -----------------------------------------------------------------------------
-- 2. Garde à la suppression
-- -----------------------------------------------------------------------------
create or replace function public.projects_delete_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- L'entreprise entière est supprimée : la cascade passe.
  if not exists (select 1 from public.organizations o where o.id = old.org_id) then return old; end if;
  -- Maintenance (clé de service, session d'administration sur la base) : pas de compte connecté.
  if public.is_service_context() then return old; end if;
  if not coalesce(public.is_org_admin(old.org_id), false) then
    raise exception 'Seul un administrateur de l''entreprise supprime un chantier' using errcode = '42501';
  end if;
  if public.bf_project_delete_blockers(old.id) <> '{}'::jsonb then
    raise exception 'Ce chantier porte des factures émises ou des factures reçues validées : il ne se supprime pas. Passez-le en « Annulé ».' using errcode = 'P0001';
  end if;
  return old;
end $$;
comment on function public.projects_delete_guard() is '[interne] Trigger : un chantier ne se supprime que par un administrateur, et jamais s''il porte des pièces comptables.';
drop trigger if exists projects_delete_guard on public.projects;
create trigger projects_delete_guard before delete on public.projects for each row execute function public.projects_delete_guard();

alter policy projects_delete on public.projects using (public.is_org_admin(org_id));

-- -----------------------------------------------------------------------------
-- 3. Ce que la suppression emporte
-- -----------------------------------------------------------------------------
create or replace function public.project_delete_summary(p_project uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  p public.projects;
begin
  select * into p from public.projects where id = p_project;
  if p.id is null or not coalesce(public.is_org_admin(p.org_id), false) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'name', p.name,
    'loge', p.loge_property_id is not null,
    'blockers', public.bf_project_delete_blockers(p.id),
    'counts', jsonb_build_object(
      'lots', (select count(*) from public.lots where project_id = p.id),
      'items', (select count(*) from public.items where project_id = p.id),
      'quotes', (select count(*) from public.quotes where project_id = p.id),
      'tenders', (select count(*) from public.tenders where project_id = p.id),
      'purchase_orders', (select count(*) from public.purchase_orders where project_id = p.id),
      'change_orders', (select count(*) from public.change_orders where project_id = p.id),
      'draft_invoices', (select count(*) from public.invoices where project_id = p.id),
      'supplier_invoices', (select count(*) from public.supplier_invoices where project_id = p.id),
      'schedule_tasks', (select count(*) from public.schedule_tasks where project_id = p.id),
      'journal_entries', (select count(*) from public.journal_entries where project_id = p.id),
      'attendance', (select count(*) from public.attendance where project_id = p.id),
      'progress_statements', (select count(*) from public.progress_statements where project_id = p.id),
      'reserves', (select count(*) from public.reserves where project_id = p.id),
      'meeting_minutes', (select count(*) from public.meeting_minutes where project_id = p.id),
      'messages', (select count(*) from public.messages where project_id = p.id),
      'documents', (select count(*) from public.documents where project_id = p.id),
      'plans', (select count(*) from public.plans where project_id = p.id),
      'members', (select count(*) from public.project_members where project_id = p.id),
      'files', (select count(*) from storage.objects o where o.bucket_id = 'chantiers' and o.name like p.org_id::text || '/' || p.id::text || '/%')
    )
  );
end $$;
comment on function public.project_delete_summary(uuid) is 'Ce que la suppression d''un chantier emporte (nombre de lignes par nature, fichiers) et ce qui l''empêche. Administrateur de l''entreprise.';
revoke all on function public.project_delete_summary(uuid) from public, anon;
grant execute on function public.project_delete_summary(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Supprimer un chantier
-- -----------------------------------------------------------------------------
create or replace function public.project_delete(p_project uuid, p_name text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  p       public.projects;
  v_files jsonb;
begin
  select * into p from public.projects where id = p_project for update;
  if p.id is null or not coalesce(public.is_org_admin(p.org_id), false) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if lower(btrim(coalesce(p_name, ''))) <> lower(btrim(p.name)) then
    raise exception 'Le nom saisi n''est pas celui du chantier' using errcode = '22023';
  end if;
  if public.bf_project_delete_blockers(p.id) <> '{}'::jsonb then
    raise exception 'Ce chantier porte des factures émises ou des factures reçues validées : il ne se supprime pas. Passez-le en « Annulé ».' using errcode = 'P0001';
  end if;

  select coalesce(jsonb_agg(o.name order by o.name), '[]'::jsonb) into v_files
    from storage.objects o where o.bucket_id = 'chantiers' and o.name like p.org_id::text || '/' || p.id::text || '/%';

  -- Les factures reçues pas encore validées ne disparaissent pas avec le chantier : elles repassent « à attribuer »
  -- (les règles habituelles s'appliquent : un contrôle déjà fait est à refaire).
  update public.supplier_invoices set project_id = null where project_id = p.id;

  -- La cascade emporte le reste ; les garde-fous des finances (lignes d'une facture contrôlée, avenants validés)
  -- sont levés le temps de la suppression, les pièces comptables ayant été écartées plus haut.
  perform set_config('buildflow.finances', '1', true);
  delete from public.projects where id = p.id;
  perform set_config('buildflow.finances', '', true);

  return jsonb_build_object('files', v_files);
end $$;
comment on function public.project_delete(uuid, text) is 'Supprime un chantier et tout ce qu''il contient, sur confirmation de son nom. Refusé s''il porte des pièces comptables. Rend les chemins des fichiers à retirer du stockage. Administrateur de l''entreprise.';
revoke all on function public.project_delete(uuid, text) from public, anon;
grant execute on function public.project_delete(uuid, text) to authenticated;

notify pgrst, 'reload schema';
