-- =============================================================================
-- BuildFlow v2 — Planning : l'intervenant répond lui-même à une demande de confirmation de venue (§ 6.2). Rejouable.
-- Les tables du planning ne sont pas ouvertes aux intervenants : ils passent par cette fonction, qui ne touche que
-- la confirmation de LEUR tâche (celle qui leur est attribuée sur le chantier). Le motif éventuel va au journal d'audit.
-- « security definer » : la fonction vérifie elle-même qui appelle (docs/MODULES.md, « Écrire une fonction sans ouvrir de brèche »).
-- =============================================================================
create or replace function public.schedule_member_answer(p_task uuid, p_answer text, p_note text default '')
returns void language plpgsql security definer set search_path = public as $$
declare
  t public.schedule_tasks;
  m public.project_members;
begin
  if auth.uid() is null then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if p_answer is null or p_answer not in ('confirmed', 'refused') then
    raise exception 'Réponse inconnue' using errcode = '22023';
  end if;
  select * into t from public.schedule_tasks where id = p_task for update;
  if not found or t.assigned_member_id is null then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  select x.* into m from public.my_project_memberships(t.project_id) x where x.id = t.assigned_member_id limit 1;
  if m.id is null then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if t.status in ('done', 'cancelled') or t.confirmation_status = 'none' then
    raise exception 'Aucune confirmation n''est attendue pour cette tâche' using errcode = '22023';
  end if;
  update public.schedule_tasks
     set confirmation_status = p_answer, confirmed_at = now(), confirmed_by_name = coalesce(nullif(m.display_name, ''), 'Intervenant')
   where id = t.id;
  perform public.audit(t.org_id, t.project_id, 'schedule_confirmation', 'schedule_tasks', t.id,
                       jsonb_build_object('confirmation_status', t.confirmation_status),
                       jsonb_build_object('confirmation_status', p_answer, 'note', coalesce(p_note, ''), 'member_id', m.id),
                       'user', coalesce(m.display_name, ''));
end $$;
comment on function public.schedule_member_answer(uuid, text, text) is 'Un intervenant confirme ou refuse sa venue (confirmed, refused) sur une tâche qui lui est attribuée et pour laquelle une confirmation est demandée.';
