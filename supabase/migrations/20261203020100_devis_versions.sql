-- =============================================================================
-- BuildFlow v2 — Devis : versions figées et changement de statut (§ 3.2). Rejouable, additive.
-- =============================================================================

-- Une seule version n par chantier.
create unique index if not exists quotes_project_version_idx on public.quotes(project_id, version);

-- Un devis envoyé ne se réécrit plus : ce que le client a reçu reste ce qu'il a reçu.
-- Seuls le statut et ses champs d'accompagnement (dates, signataire, motif, PDF) bougent encore.
create or replace function public.quotes_freeze()
returns trigger language plpgsql as $$
begin
  if old.status <> 'draft' and (
       new.snapshot is distinct from old.snapshot
    or new.total_excl is distinct from old.total_excl
    or new.total_vat is distinct from old.total_vat
    or new.total_incl is distinct from old.total_incl
    or new.number is distinct from old.number
    or new.version is distinct from old.version
    or new.presentation is distinct from old.presentation
    or new.intro is distinct from old.intro
    or new.conditions is distinct from old.conditions
    or new.project_id is distinct from old.project_id) then
    raise exception 'Un devis envoyé ne se modifie plus : créez une nouvelle version.' using errcode = '22000';
  end if;
  if old.status in ('accepted', 'refused', 'superseded') and new.status = 'draft' then
    raise exception 'Un devis clôturé ne redevient pas un brouillon.' using errcode = '22000';
  end if;
  return new;
end $$;
comment on function public.quotes_freeze() is '[interne] Trigger : un devis sorti du brouillon garde son contenu et ses totaux.';
drop trigger if exists quotes_freeze on public.quotes;
create trigger quotes_freeze before update on public.quotes for each row execute function public.quotes_freeze();

-- Changement de statut en une transaction. Fonction « security invoker » : les droits sont ceux de l'appelant,
-- la RLS de quotes et de projects reste seule juge (un compte sans droit d'écriture ne modifie aucune ligne).
--   sent     : date et auteur de l'envoi ;
--   accepted : date et nom du signataire ; les autres versions envoyées du chantier passent « remplacé » ;
--              un chantier encore en prospect ou en devis passe « planifié » (le devis accepté devient son budget) ;
--   refused  : motif obligatoire.
create or replace function public.devis_set_quote_status(p_quote uuid, p_status text, p_name text default '', p_reason text default '')
returns public.quotes language plpgsql security invoker set search_path = public as $$
declare
  q public.quotes;
begin
  select * into q from public.quotes where id = p_quote;
  if not found then
    raise exception 'Devis introuvable' using errcode = '42501';
  end if;
  if p_status = 'sent' then
    if q.status <> 'draft' then raise exception 'Seul un brouillon peut être envoyé.' using errcode = '22000'; end if;
    if q.snapshot is null then raise exception 'Le devis est vide.' using errcode = '22000'; end if;
    update public.quotes set status = 'sent', sent_at = now(), sent_by = auth.uid() where id = p_quote returning * into q;
  elsif p_status = 'accepted' then
    if q.status <> 'sent' then raise exception 'Seul un devis envoyé peut être accepté.' using errcode = '22000'; end if;
    update public.quotes set status = 'accepted', accepted_at = now(), accepted_by_name = coalesce(p_name, '') where id = p_quote returning * into q;
    update public.quotes set status = 'superseded' where project_id = q.project_id and id <> p_quote and status in ('sent', 'accepted');
    update public.projects set status = 'planned' where id = q.project_id and status in ('lead', 'quote');
  elsif p_status = 'refused' then
    if q.status <> 'sent' then raise exception 'Seul un devis envoyé peut être refusé.' using errcode = '22000'; end if;
    if coalesce(btrim(p_reason), '') = '' then raise exception 'Le motif du refus est obligatoire.' using errcode = '22000'; end if;
    update public.quotes set status = 'refused', refused_reason = p_reason where id = p_quote returning * into q;
  else
    raise exception 'Statut inconnu' using errcode = '22000';
  end if;
  if q.id is null then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  return q;
end $$;
comment on function public.devis_set_quote_status(uuid, text, text, text) is 'Envoi, acceptation ou refus d''un devis, avec les droits de l''appelant (RLS).';
