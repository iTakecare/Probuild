-- =============================================================================
-- BuildFlow v2 — Suivi : le sous-traitant note lui-même « corrigée » une réserve qui lui est assignée (§ 7.3). Rejouable.
-- La table des réserves n'est pas ouverte aux intervenants : ils passent par cette fonction. La levée reste à
-- l'entreprise (jamais à l'intervenant, jamais à un agent). Le trigger d'audit de la table trace le changement.
-- =============================================================================
create or replace function public.reserve_member_fixed(p_reserve uuid, p_note text default '')
returns void language plpgsql security definer set search_path = public as $$
declare
  r public.reserves;
begin
  if auth.uid() is null then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  select * into r from public.reserves where id = p_reserve for update;
  if not found or r.assigned_member_id is null
     or not exists (select 1 from public.my_project_memberships(r.project_id) x where x.id = r.assigned_member_id) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if r.status not in ('open', 'assigned') then
    raise exception 'Cette réserve n''attend pas de correction' using errcode = '22023';
  end if;
  update public.reserves set status = 'fixed', fixed_at = now(), fixed_note = coalesce(p_note, '') where id = r.id;
end $$;
comment on function public.reserve_member_fixed(uuid, text) is 'Le sous-traitant à qui une réserve est assignée la note corrigée ; la levée reste décidée par l''entreprise.';
