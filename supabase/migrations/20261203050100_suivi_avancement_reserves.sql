-- =============================================================================
-- BuildFlow v2 — Suivi : circuit de l'état d'avancement (§ 7.2) et numérotation des réserves (§ 7.3). Rejouable.
-- =============================================================================

-- Déclaré → validé par le chef de chantier (l'avancement des postes est mis à jour) → contrôlé par un administrateur
-- (alors seulement facturable). Fonction « security invoker » : la RLS de l'appelant s'applique à chaque écriture.
create or replace function public.progress_statement_decide(p_statement uuid, p_step text, p_note text default null)
returns void language plpgsql security invoker set search_path = public as $$
declare
  s public.progress_statements;
begin
  select * into s from public.progress_statements where id = p_statement for update;
  if not found then
    raise exception 'État d''avancement introuvable' using errcode = 'P0002';
  end if;
  if not coalesce(public.can_edit_org(s.org_id), false) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;

  if p_step = 'validate' then
    if s.status not in ('draft', 'declared') then
      raise exception 'Seul un état déclaré peut être validé';
    end if;
    update public.progress_lines set validated_pct = coalesce(validated_pct, declared_pct) where statement_id = s.id;
    update public.items i set progress_pct = l.validated_pct
      from public.progress_lines l where l.statement_id = s.id and l.item_id = i.id and i.project_id = s.project_id;
    update public.progress_statements
       set status = 'validated', validated_by = auth.uid(), validated_at = now(), note = coalesce(p_note, note)
     where id = s.id;

  elsif p_step = 'control' then
    if not coalesce(public.is_org_admin(s.org_id), false) then
      raise exception 'Le contrôle avant facturation revient à un administrateur' using errcode = '42501';
    end if;
    if s.status <> 'validated' then
      raise exception 'Seul un état validé peut être contrôlé';
    end if;
    update public.progress_statements
       set status = 'controlled', controlled_by = auth.uid(), controlled_at = now(), note = coalesce(p_note, note)
     where id = s.id;

  elsif p_step = 'reject' then
    if s.status not in ('draft', 'declared', 'validated') then
      raise exception 'Cet état ne peut plus être refusé';
    end if;
    -- Un état déjà validé avait fait avancer les postes : on revient à l'avancement précédent.
    if s.status = 'validated' then
      update public.items i set progress_pct = l.previous_pct
        from public.progress_lines l where l.statement_id = s.id and l.item_id = i.id and i.project_id = s.project_id;
    end if;
    update public.progress_statements set status = 'rejected', note = coalesce(p_note, note) where id = s.id;

  else
    raise exception 'Étape inconnue : %', p_step;
  end if;
end $$;
comment on function public.progress_statement_decide(uuid, text, text) is 'Circuit d''un état d''avancement : validate (chef de chantier, met à jour l''avancement des postes), control (administrateur, avant facturation), reject.';

-- Numéro d'une réserve dans son chantier, attribué à la création.
create or replace function public.bf_reserve_number()
returns trigger language plpgsql as $$
begin
  if coalesce(new.number, 0) <= 0 then
    select coalesce(max(r.number), 0) + 1 into new.number from public.reserves r where r.project_id = new.project_id;
  end if;
  return new;
end $$;
comment on function public.bf_reserve_number() is '[interne] Trigger : numéro d''une réserve dans son chantier.';
drop trigger if exists reserves_number on public.reserves;
create trigger reserves_number before insert on public.reserves for each row execute function public.bf_reserve_number();
