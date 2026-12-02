-- =============================================================================
-- BuildFlow v2 — Planning : la date de fin prévue ignore le jalon « fin contractuelle ». Rejouable.
-- Ce jalon est un repère posé à la date du contrat : il ne dit pas quand les travaux finissent. Sans cette exclusion,
-- la fin prévue du chantier restait collée à la date contractuelle et un retard ne se voyait jamais.
-- Même fonction que dans 20261203040100, seule la dernière mise à jour de projects change.
-- =============================================================================

create or replace function public.schedule_decide_change(p_change uuid, p_decision text, p_note text default '', p_kind text default 'user')
returns void language plpgsql security invoker set search_path = public as $$
declare
  c        public.schedule_changes;
  v_max    integer;
  v_worst  integer;
  v_delay  integer;
  e        jsonb;
begin
  select * into c from public.schedule_changes where id = p_change for update;
  if not found then
    raise exception 'Glissement introuvable' using errcode = 'P0002';
  end if;
  if not coalesce(public.can_edit_org(c.org_id), false) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if c.status <> 'proposed' then
    raise exception 'Ce glissement a déjà été traité';
  end if;
  if p_decision not in ('validated', 'adjusted', 'refused', 'cancelled') then
    raise exception 'Décision inconnue : %', p_decision;
  end if;
  if p_kind not in ('user', 'agent') then
    raise exception 'Type de décideur inconnu : %', p_kind;
  end if;

  if p_decision in ('validated', 'adjusted') then
    if c.new_start is null or c.new_end is null or c.new_end < c.new_start then
      raise exception 'Nouvelles dates incomplètes';
    end if;
    -- § 2.7 : un agent ne valide seul qu'un décalage de N jours ouvrés au plus (2 par défaut), sans effet sur la date de fin.
    if p_kind = 'agent' then
      select coalesce(nullif(o.settings ->> 'agent_max_shift_days', '')::integer, 2) into v_max from public.organizations o where o.id = c.org_id;
      if c.old_project_end is distinct from c.new_project_end then
        raise exception 'La date de fin du chantier change : validation par une personne habilitée' using errcode = '42501';
      end if;
      select greatest(
               abs(public.bf_workdays(c.old_start, c.new_start)), abs(public.bf_workdays(c.old_end, c.new_end)),
               coalesce((select max(greatest(abs(public.bf_workdays((x ->> 'old_start')::date, (x ->> 'new_start')::date)),
                                             abs(public.bf_workdays((x ->> 'old_end')::date, (x ->> 'new_end')::date))))
                         from jsonb_array_elements(c.impact) x), 0))
        into v_worst;
      if v_worst > coalesce(v_max, 2) then
        raise exception 'Décalage de % jours ouvrés, au-delà du seuil de % : validation par une personne habilitée', v_worst, coalesce(v_max, 2) using errcode = '42501';
      end if;
    end if;

    select p.confirm_delay_days into v_delay from public.projects p where p.id = c.project_id;

    update public.schedule_tasks t
       set start_date = c.new_start, end_date = c.new_end,
           duration_days = greatest(1, public.bf_workdays(c.new_start - 1, c.new_end)),
           confirmation_status = case when t.assigned_partner_id is not null and t.confirmation_status <> 'none' then 'pending' else t.confirmation_status end,
           confirmation_due = case when t.assigned_partner_id is not null and t.confirmation_status <> 'none' then c.new_start - coalesce(v_delay, 7) else t.confirmation_due end,
           confirmed_at = case when t.assigned_partner_id is not null and t.confirmation_status <> 'none' then null else t.confirmed_at end
     where t.id = c.task_id and t.project_id = c.project_id;

    for e in select * from jsonb_array_elements(c.impact) loop
      if (e ->> 'task_id')::uuid = c.task_id then
        continue;
      end if;
      update public.schedule_tasks t
         set start_date = (e ->> 'new_start')::date, end_date = (e ->> 'new_end')::date,
             duration_days = greatest(1, public.bf_workdays((e ->> 'new_start')::date - 1, (e ->> 'new_end')::date)),
             confirmation_status = case when t.assigned_partner_id is not null and t.confirmation_status <> 'none' then 'pending' else t.confirmation_status end,
             confirmation_due = case when t.assigned_partner_id is not null and t.confirmation_status <> 'none' then (e ->> 'new_start')::date - coalesce(v_delay, 7) else t.confirmation_due end,
             confirmed_at = case when t.assigned_partner_id is not null and t.confirmation_status <> 'none' then null else t.confirmed_at end
       where t.id = (e ->> 'task_id')::uuid and t.project_id = c.project_id and t.status not in ('done', 'cancelled');
    end loop;

    update public.projects p
       set planned_end_date = (select max(t.end_date) from public.schedule_tasks t where t.project_id = c.project_id and t.status <> 'cancelled'
                                 and coalesce(t.milestone_kind, '') <> 'contractual_end')
     where p.id = c.project_id;
  end if;

  update public.schedule_changes
     set status = p_decision, decided_by = auth.uid(), decided_by_kind = p_kind, decided_at = now(), decision_note = coalesce(p_note, '')
   where id = p_change;
end $$;
comment on function public.schedule_decide_change(uuid, text, text, text) is 'Valide, ajuste, refuse ou annule un glissement proposé ; à la validation, applique les dates de la tâche et de celles qu''elle décale. Un agent ne valide que sous le seuil organizations.settings.agent_max_shift_days (2 jours ouvrés) et sans effet sur la date de fin.';
