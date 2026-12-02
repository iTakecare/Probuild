-- =============================================================================
-- BuildFlow v2 — module Documents : lecture des fichiers par les intervenants extérieurs,
-- plans (versions, qui a vu quoi) et points numérotés sur plan. Rejouable, additive.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Points sur plan : numéro, lot concerné, réponse et clôture
-- -----------------------------------------------------------------------------
alter table public.plan_annotations add column if not exists number integer;
alter table public.plan_annotations add column if not exists lot_id uuid references public.lots(id) on delete set null;
alter table public.plan_annotations add column if not exists answer text not null default '';
alter table public.plan_annotations add column if not exists closed_at timestamptz;
alter table public.plan_annotations add column if not exists closed_by uuid references auth.users(id) on delete set null;

-- Numéro du point : suite par plan (toutes versions), pour qu'un point garde son numéro d'un indice à l'autre.
create or replace function public.plan_annotation_number()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.number is null then
    select coalesce(max(a.number), 0) + 1 into new.number
    from public.plan_annotations a
    join public.plan_versions v on v.id = a.plan_version_id
    where v.plan_id = (select plan_id from public.plan_versions where id = new.plan_version_id);
  end if;
  if new.created_by is null then new.created_by := auth.uid(); end if;
  return new;
end $$;
drop trigger if exists plan_annotations_number on public.plan_annotations;
create trigger plan_annotations_number before insert on public.plan_annotations for each row execute function public.plan_annotation_number();

create or replace function public.plan_annotation_close()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'closed' and old.status is distinct from 'closed' then
    new.closed_at := now();
    new.closed_by := auth.uid();
  elsif new.status <> 'closed' then
    new.closed_at := null;
    new.closed_by := null;
  end if;
  return new;
end $$;
drop trigger if exists plan_annotations_close on public.plan_annotations;
create trigger plan_annotations_close before update on public.plan_annotations for each row execute function public.plan_annotation_close();
drop trigger if exists plan_annotations_audit on public.plan_annotations;
create trigger plan_annotations_audit after insert or update or delete on public.plan_annotations for each row execute function public.audit_row();

-- -----------------------------------------------------------------------------
-- Versions de plan : la dernière publiée fait foi, les précédentes restent consultables (§ 3.6)
-- -----------------------------------------------------------------------------
create or replace function public.plan_version_publisher()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.published_by is null then new.published_by := auth.uid(); end if;
  return new;
end $$;
drop trigger if exists plan_versions_publisher on public.plan_versions;
create trigger plan_versions_publisher before insert on public.plan_versions for each row execute function public.plan_version_publisher();

create or replace function public.plan_version_supersede()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'current' then
    update public.plan_versions set status = 'superseded'
    where plan_id = new.plan_id and id <> new.id and status = 'current';
  end if;
  return null;
end $$;
drop trigger if exists plan_versions_supersede on public.plan_versions;
create trigger plan_versions_supersede after insert on public.plan_versions for each row execute function public.plan_version_supersede();
drop trigger if exists plan_versions_audit on public.plan_versions;
create trigger plan_versions_audit after insert or update or delete on public.plan_versions for each row execute function public.audit_row();

-- Qui a ouvert quelle version (preuve de diffusion)
create table if not exists public.plan_version_views (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.organizations(id) on delete cascade,
  project_id      uuid not null references public.projects(id) on delete cascade,
  plan_version_id uuid not null references public.plan_versions(id) on delete cascade,
  user_id         uuid not null references auth.users(id) on delete cascade,
  member_id       uuid references public.project_members(id) on delete set null,
  viewer_name     text not null default '',
  viewer_role     text not null default '',
  first_seen_at   timestamptz not null default now(),
  last_seen_at    timestamptz not null default now(),
  unique (plan_version_id, user_id)
);
select public.bf_project_table('plan_version_views');
-- Les lignes ne s'écrivent que par mark_plan_version_seen : personne ne déclare une lecture à la place d'un autre.
drop policy if exists plan_version_views_insert on public.plan_version_views;
drop policy if exists plan_version_views_update on public.plan_version_views;
drop policy if exists plan_version_views_delete on public.plan_version_views;

-- -----------------------------------------------------------------------------
-- Plans vus par un intervenant : ceux ouverts à son rôle ; un exécutant ne voit que les plans généraux et ceux de ses lots
-- -----------------------------------------------------------------------------
create or replace view public.portal_plans with (security_barrier = true) as
select p.id, p.project_id, p.lot_id, p.title, p.discipline, p.created_at
from public.plans p
where public.my_project_role(p.project_id) = any (p.visible_to)
  and (public.my_project_role(p.project_id) not in ('subcontractor', 'engineer', 'coordinator', 'peb_certifier', 'surveyor')
       or p.lot_id is null or p.lot_id in (select public.my_lot_ids(p.project_id)));

create or replace view public.portal_plan_versions with (security_barrier = true) as
select v.id, v.project_id, v.plan_id, v.index_label, v.file_path, v.format, v.version_date, v.author, v.status, v.created_at
from public.plan_versions v
where v.status <> 'draft' and v.plan_id in (select pp.id from public.portal_plans pp where pp.project_id = v.project_id);

-- Points visibles : tous pour l'architecte et le maître d'œuvre ; pour les autres, ceux qui leur sont attribués ou qui visent leurs lots.
create or replace view public.portal_plan_annotations with (security_barrier = true) as
select a.id, a.project_id, a.plan_version_id, a.number, a.page, a.x, a.y, a.kind, a.body, a.answer, a.status, a.lot_id, a.created_at, a.closed_at
from public.plan_annotations a
where a.plan_version_id in (select pv.id from public.portal_plan_versions pv where pv.project_id = a.project_id)
  and a.kind <> 'note'
  and (public.my_project_role(a.project_id) in ('architect', 'project_manager', 'general_contractor')
       or a.assigned_member_id in (select m.id from public.my_project_memberships(a.project_id) m)
       or a.lot_id in (select public.my_lot_ids(a.project_id)));

-- Enregistre que l'appelant a ouvert cette version (personnel interne ou intervenant qui la voit).
create or replace function public.mark_plan_version_seen(p_version uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v public.plan_versions;
  v_member public.project_members;
  v_name text;
  v_role text;
begin
  if auth.uid() is null then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  select * into v from public.plan_versions where id = p_version;
  if v.id is null then
    raise exception 'Version de plan inconnue' using errcode = 'P0002';
  end if;
  if not (coalesce(public.is_org_staff(v.org_id), false)
          or exists (select 1 from public.portal_plan_versions pv where pv.id = p_version)) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  select * into v_member from public.my_project_memberships(v.project_id) limit 1;
  select coalesce(nullif(pr.full_name, ''), pr.email, '') into v_name from public.profiles pr where pr.id = auth.uid();
  v_role := coalesce(v_member.role::text, public.org_role_of(v.org_id)::text, '');
  insert into public.plan_version_views (org_id, project_id, plan_version_id, user_id, member_id, viewer_name, viewer_role)
  values (v.org_id, v.project_id, v.id, auth.uid(), v_member.id, coalesce(v_name, ''), v_role)
  on conflict (plan_version_id, user_id) do update set last_seen_at = now();
end $$;
comment on function public.mark_plan_version_seen(uuid) is 'Trace l''ouverture d''une version de plan par l''appelant, s''il a le droit de la voir.';

-- -----------------------------------------------------------------------------
-- Fichiers : un intervenant extérieur lit dans le bucket les seuls fichiers que ses vues portal_* lui montrent.
-- Le lien de téléchargement est une URL signée de courte durée, délivrée par le service de fichiers
-- uniquement si cette fonction dit oui.
-- -----------------------------------------------------------------------------
create or replace function public.can_read_file(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.is_org_staff(public.storage_org(p_name)), false)
      or exists (select 1 from public.portal_documents d where d.file_path = p_name)
      or exists (select 1 from public.portal_plan_versions v where v.file_path = p_name)
      or exists (select 1 from public.portal_handover h where h.file_path = p_name)
      or exists (select 1 from public.finish_options fo join public.finish_choices fc on fc.id = fo.choice_id
                 where fo.photo_path = p_name and fc.status <> 'draft'
                   and public.my_project_role(fc.project_id) in ('client', 'architect', 'project_manager'));
$$;
comment on function public.can_read_file(text) is 'Vrai si l''appelant peut lire ce fichier du bucket « chantiers » : personnel de l''entreprise, ou intervenant à qui une vue portal_* le montre.';

drop policy if exists chantiers_member_read on storage.objects;
create policy chantiers_member_read on storage.objects for select to authenticated
  using (bucket_id = 'chantiers' and public.can_read_file(name));

-- Un document porte toujours son déposant.
create or replace function public.document_uploader()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.uploaded_by is null then new.uploaded_by := auth.uid(); end if;
  return new;
end $$;
drop trigger if exists documents_uploader on public.documents;
create trigger documents_uploader before insert on public.documents for each row execute function public.document_uploader();

-- Dossier de fin de chantier : la validation et la remise sont datées et signées par la base.
create or replace function public.handover_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('validated', 'released') and old.status not in ('validated', 'released') then
    new.validated_at := now();
    new.validated_by := auth.uid();
  end if;
  if new.status = 'released' and old.status <> 'released' then
    new.released_at := now();
  elsif new.status <> 'released' then
    new.released_at := null;
  end if;
  if new.status in ('missing', 'to_validate') then
    new.validated_at := null;
    new.validated_by := null;
  end if;
  return new;
end $$;
drop trigger if exists handover_items_stamp on public.handover_items;
create trigger handover_items_stamp before update on public.handover_items for each row execute function public.handover_stamp();
drop trigger if exists handover_items_audit on public.handover_items;
create trigger handover_items_audit after insert or update or delete on public.handover_items for each row execute function public.audit_row();

notify pgrst, 'reload schema';
