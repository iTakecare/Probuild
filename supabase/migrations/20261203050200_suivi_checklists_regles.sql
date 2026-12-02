-- =============================================================================
-- BuildFlow v2 — Suivi : règles des check-lists tenues par la base (§ 7.5). Rejouable.
--  1. Une check-list ne se clôture que si chaque point est coché et chaque photo obligatoire jointe.
--  2. La dérogation est réservée à un administrateur, avec un motif ; la base note qui et quand.
--  3. Une tâche du planning marquée « check-list obligatoire » ne démarre pas tant qu'aucune check-list liée
--     n'est complète ou couverte par une dérogation.
-- Fonctions de trigger [interne] : jamais appelées par l'API. Le contexte de service (reprise de données) passe.
-- =============================================================================

create or replace function public.bf_checklist_run_guard()
returns trigger language plpgsql set search_path = public as $$
declare
  v_open integer;
begin
  if public.is_service_context() then
    return new;
  end if;
  if new.status = 'complete' and (tg_op = 'INSERT' or old.status is distinct from 'complete') then
    select count(*) into v_open
      from jsonb_array_elements(coalesce(new.answers, '[]'::jsonb)) a
     where not coalesce((a ->> 'done')::boolean, false)
        or (coalesce((a ->> 'photo_required')::boolean, false) and coalesce(a ->> 'document_id', '') = '');
    if jsonb_array_length(coalesce(new.answers, '[]'::jsonb)) = 0 or v_open > 0 then
      raise exception 'Check-list incomplète : % point(s) restent à cocher ou sans photo obligatoire', v_open using errcode = '22023';
    end if;
    new.completed_at := coalesce(new.completed_at, now());
  end if;
  if new.status = 'waived' and (tg_op = 'INSERT' or old.status is distinct from 'waived') then
    if not coalesce(public.is_org_admin(new.org_id), false) then
      raise exception 'La dérogation revient à un administrateur' using errcode = '42501';
    end if;
    if coalesce(trim(new.waiver_reason), '') = '' then
      raise exception 'Une dérogation demande un motif' using errcode = '22023';
    end if;
    new.waived_by := auth.uid();
    new.waived_at := now();
  end if;
  if new.status = 'open' then
    new.completed_at := null;
    new.waived_by := null;
    new.waived_at := null;
  end if;
  return new;
end $$;
comment on function public.bf_checklist_run_guard() is '[interne] Trigger : une check-list ne se clôture que complète ; dérogation réservée à un administrateur, avec motif.';
drop trigger if exists checklist_runs_guard on public.checklist_runs;
create trigger checklist_runs_guard before insert or update on public.checklist_runs for each row execute function public.bf_checklist_run_guard();

create or replace function public.bf_task_checklist_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if public.is_service_context() then
    return new;
  end if;
  if new.checklist_required and old.status = 'planned' and new.status in ('in_progress', 'done')
     and not exists (select 1 from public.checklist_runs r where r.task_id = new.id and r.status in ('complete', 'waived')) then
    raise exception 'Cette tâche exige une check-list complète (ou une dérogation) avant de démarrer' using errcode = '22023';
  end if;
  return new;
end $$;
comment on function public.bf_task_checklist_guard() is '[interne] Trigger : une tâche à check-list obligatoire ne démarre pas sans check-list complète ou dérogation.';
drop trigger if exists schedule_tasks_checklist_guard on public.schedule_tasks;
create trigger schedule_tasks_checklist_guard before update of status on public.schedule_tasks for each row execute function public.bf_task_checklist_guard();
