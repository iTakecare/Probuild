-- =============================================================================
-- BuildFlow v2 — socle : journal d'audit des chantiers, de leurs intervenants et de leur structure (§ 1.4).
-- audit_row() journalise les tables à org_id / project_id ; un chantier se journalise sous son propre identifiant.
-- =============================================================================
create or replace function public.audit_project_row()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_row jsonb := to_jsonb(coalesce(new, old));
begin
  -- Une modification qui ne change rien d'autre que updated_at n'est pas journalisée.
  if tg_op = 'UPDATE' and (to_jsonb(new) - 'updated_at') = (to_jsonb(old) - 'updated_at') then return new; end if;
  -- À la suppression, l'entreprise peut déjà être en cours de suppression : rien à écrire.
  if tg_op = 'DELETE' and not exists (select 1 from public.organizations o where o.id = old.org_id) then return old; end if;
  insert into public.audit_log (org_id, project_id, actor_id, actor_kind, action, target_type, target_id, before, after)
  values ((v_row->>'org_id')::uuid, (v_row->>'id')::uuid, auth.uid(),
          case when auth.uid() is null then 'system' else 'user' end,
          lower(tg_op), tg_table_name, (v_row->>'id')::uuid,
          case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

-- Trigger générique : même garde à la suppression (une entreprise supprimée emporte ses lignes en cascade).
create or replace function public.audit_row()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_row jsonb := to_jsonb(coalesce(new, old));
begin
  if tg_op = 'DELETE' and not exists (select 1 from public.organizations o where o.id = (v_row->>'org_id')::uuid) then return old; end if;
  insert into public.audit_log (org_id, project_id, actor_id, actor_kind, action, target_type, target_id, before, after)
  values ((v_row->>'org_id')::uuid, nullif(v_row->>'project_id', '')::uuid, auth.uid(),
          case when auth.uid() is null then 'system' else 'user' end,
          lower(tg_op), tg_table_name, (v_row->>'id')::uuid,
          case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

-- Le chantier lui-même : project_id = son identifiant (le trigger générique le laissait vide).
drop trigger if exists projects_audit on public.projects;
create trigger projects_audit after insert or update or delete on public.projects for each row execute function public.audit_project_row();

drop trigger if exists lots_audit on public.lots;
create trigger lots_audit after insert or update or delete on public.lots for each row execute function public.audit_row();

-- Postes : chaque prix et chaque quantité laissent une trace.
drop trigger if exists items_audit on public.items;
create trigger items_audit after insert or update or delete on public.items for each row execute function public.audit_row();
