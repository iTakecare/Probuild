-- =============================================================================
-- BuildFlow — présences : le coût horaire d'une ligne n'est jamais choisi par la personne qui pointe.
-- La policy attendance_self_insert laisse un membre du chantier écrire sa propre ligne : sans ce garde, il pouvait
-- y mettre le coût horaire de son choix (et fausser le coût de main-d'œuvre du chantier). Désormais, hors bureau,
-- le coût vient de la fiche de la personne dans l'entreprise à la création, et ne change plus ensuite.
-- Additive et rejouable.
-- =============================================================================
create or replace function public.attendance_cost_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_org uuid;
begin
  if auth.uid() is null or public.is_service_context() then return new; end if;
  select org_id into v_org from public.projects where id = new.project_id;
  -- Le bureau corrige une présence, coût compris.
  if coalesce(public.can_edit_org(v_org), false) then return new; end if;
  if tg_op = 'UPDATE' then
    new.hourly_cost := old.hourly_cost;
    return new;
  end if;
  new.hourly_cost := (select m.hourly_cost from public.memberships m
                      where m.user_id = auth.uid() and m.org_id = v_org and m.active and m.role <> 'overlane' limit 1);
  return new;
end $$;
comment on function public.attendance_cost_guard() is '[interne] Trigger : hors bureau, le coût horaire d''une présence vient de la fiche de la personne et ne se modifie pas.';

drop trigger if exists attendance_cost_guard on public.attendance;
create trigger attendance_cost_guard before insert or update on public.attendance
  for each row execute function public.attendance_cost_guard();
