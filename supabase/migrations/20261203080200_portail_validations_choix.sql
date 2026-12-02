-- =============================================================================
-- BuildFlow v2 — module Portail : réponses aux validations formelles (compte ou lien à jeton),
-- choix des finitions par le client, PV de réunion visibles des intervenants, notifications. Rejouable, additive.
-- =============================================================================

-- Qui a répondu, par quel moyen : le compte, ou le lien personnel (dont on garde l'identifiant).
alter table public.validation_responses add column if not exists via text not null default 'account' check (via in ('account', 'token', 'staff'));
alter table public.validation_responses add column if not exists token_id uuid references public.access_tokens(id) on delete set null;
-- Une seule réponse par intervenant et par version soumise.
create unique index if not exists validation_responses_once_idx on public.validation_responses(request_id, member_id, target_version) where member_id is not null;

-- Les réponses ne s'écrivent que par les fonctions ci-dessous : personne ne répond à la place d'un validateur.
drop policy if exists validation_responses_insert on public.validation_responses;
drop policy if exists validation_responses_update on public.validation_responses;
drop policy if exists validation_responses_delete on public.validation_responses;

-- Notification interne (les fonctions préviennent le demandeur). Jamais appelée par l'API.
create or replace function public.bf_notify(p_org uuid, p_project uuid, p_user uuid, p_kind text, p_title text, p_body text, p_href text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_user is null then return; end if;
  insert into public.notifications (org_id, project_id, user_id, kind, title, body, href)
  values (p_org, p_project, p_user, coalesce(p_kind, 'info'), p_title, coalesce(p_body, ''), coalesce(p_href, ''));
end $$;
comment on function public.bf_notify(uuid, uuid, uuid, text, text, text, text) is '[interne] Écrit une notification pour un utilisateur. Réservé aux fonctions qui ont vérifié l''appelant.';

-- Enregistre une réponse et recalcule l'état de la demande. Jamais appelée par l'API.
-- Règle (§ 9.3) : un refus motivé refuse la demande ; elle n'est approuvée que si CHAQUE rôle requis a répondu favorablement.
create or replace function public.bf_validation_respond(p_request uuid, p_member public.project_members, p_user uuid, p_name text, p_decision text, p_option text, p_reason text, p_via text, p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r public.validation_requests;
  v_status text;
  v_option text := nullif(trim(coalesce(p_option, '')), '');
  v_reason text := trim(coalesce(p_reason, ''));
  v_name text := trim(coalesce(p_name, ''));
begin
  select * into r from public.validation_requests where id = p_request for update;
  if r.id is null or p_member.id is null or p_member.project_id <> r.project_id or p_member.status <> 'active' then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if not (p_member.role = any (r.required_roles)) then
    raise exception 'Cette validation ne vous est pas adressée' using errcode = '42501';
  end if;
  if r.status <> 'pending' then
    raise exception 'Cette demande n''attend plus de réponse' using errcode = '22023';
  end if;
  if p_decision not in ('approved', 'refused') then
    raise exception 'Réponse attendue : approuver ou refuser' using errcode = '22023';
  end if;
  if p_decision = 'refused' and v_reason = '' then
    raise exception 'Un refus doit être motivé' using errcode = '22023';
  end if;
  if p_decision = 'approved' and jsonb_array_length(r.options) > 0 then
    if v_option is null or not exists (select 1 from jsonb_array_elements(r.options) o where o->>'key' = v_option) then
      raise exception 'Choisissez une des options proposées' using errcode = '22023';
    end if;
  end if;
  if v_name = '' then v_name := coalesce(nullif(p_member.display_name, ''), ''); end if;
  if exists (select 1 from public.validation_responses x where x.request_id = r.id and x.member_id = p_member.id and x.target_version = r.target_version) then
    raise exception 'Vous avez déjà répondu à cette demande' using errcode = '23505';
  end if;

  insert into public.validation_responses (org_id, project_id, request_id, member_id, user_id, role, responder_name, decision, chosen_option, reason, target_version, via, token_id)
  values (r.org_id, r.project_id, r.id, p_member.id, p_user, p_member.role::text, v_name, p_decision, case when p_decision = 'approved' then v_option end, v_reason, r.target_version, p_via, p_token);

  if p_decision = 'refused' then
    v_status := 'refused';
  elsif not exists (
    select 1 from unnest(r.required_roles) need(role)
    where not exists (select 1 from public.validation_responses x
                      where x.request_id = r.id and x.target_version = r.target_version and x.decision = 'approved' and x.role = need.role::text)) then
    v_status := 'approved';
  else
    v_status := 'pending';
  end if;
  if v_status <> 'pending' then
    update public.validation_requests
    set status = v_status, closed_at = now(), chosen_option = case when v_status = 'approved' then coalesce(v_option, chosen_option) end
    where id = r.id;
  end if;
  perform public.bf_notify(r.org_id, r.project_id, r.created_by, 'validation',
    case when p_decision = 'approved' then 'Validation approuvée : ' else 'Validation refusée : ' end || r.title,
    v_name || case when v_reason <> '' then ' — ' || v_reason else '' end,
    '/app/chantiers/' || r.project_id || '/echanges/validations');
  return jsonb_build_object('status', v_status, 'decision', p_decision, 'responded_at', now(), 'responder_name', v_name);
end $$;
comment on function public.bf_validation_respond(uuid, public.project_members, uuid, text, text, text, text, text, uuid) is '[interne] Enregistre la réponse d''un validateur déjà identifié et recalcule l''état de la demande.';

-- Réponse d'un intervenant connecté (client, architecte, sous-traitant…) : identifié par son compte.
create or replace function public.respond_validation(p_request uuid, p_decision text, p_option text default null, p_reason text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r public.validation_requests;
  m public.project_members;
  v_name text;
begin
  if auth.uid() is null then raise exception 'Accès refusé' using errcode = '42501'; end if;
  select * into r from public.validation_requests where id = p_request;
  if r.id is null then raise exception 'Accès refusé' using errcode = '42501'; end if;
  select x.* into m from public.my_project_memberships(r.project_id) x where x.role = any (r.required_roles) limit 1;
  if m.id is null then raise exception 'Cette validation ne vous est pas adressée' using errcode = '42501'; end if;
  select coalesce(nullif(pr.full_name, ''), pr.email) into v_name from public.profiles pr where pr.id = auth.uid();
  return public.bf_validation_respond(r.id, m, auth.uid(), v_name, p_decision, p_option, p_reason, 'account', null);
end $$;
comment on function public.respond_validation(uuid, text, text, text) is 'Réponse datée et tracée d''un intervenant connecté à une demande de validation qui vise son rôle.';

-- Lien personnel de validation pour un intervenant sans compte : personnel qui écrit dans le chantier.
create or replace function public.create_validation_link(p_request uuid, p_member uuid, p_days integer default 14)
returns text language plpgsql security definer set search_path = public as $$
declare
  r public.validation_requests;
  m public.project_members;
  v_tok record;
begin
  select * into r from public.validation_requests where id = p_request;
  if r.id is null or not coalesce(public.can_edit_org(r.org_id), false) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  select * into m from public.project_members where id = p_member and project_id = r.project_id and status = 'active';
  if m.id is null or not (m.role = any (r.required_roles)) then
    raise exception 'Cet intervenant ne fait pas partie des validateurs de cette demande' using errcode = '22023';
  end if;
  select * into v_tok from public.bf_new_access_token(r.org_id, 'validation', r.project_id, 'validation_request', r.id, m.partner_id, m.id, p_days);
  return v_tok.token;
end $$;
comment on function public.create_validation_link(uuid, uuid, integer) is 'Crée le lien personnel par lequel un intervenant sans compte répond à une demande de validation ; rend le jeton une seule fois.';

-- Ce que le lien de validation montre (sans compte) : la demande, ses options, la réponse déjà donnée par ce validateur.
create or replace function public.token_validation_info(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v public.access_tokens;
  r public.validation_requests;
  m public.project_members;
begin
  v := public.resolve_access_token(p_token, 'validation');
  select * into r from public.validation_requests where id = v.target_id and status <> 'draft';
  select * into m from public.project_members where id = v.member_id and status = 'active';
  if r.id is null or m.id is null then raise exception 'Lien invalide ou expiré' using errcode = '28000'; end if;
  return jsonb_build_object(
    'id', r.id, 'kind', r.kind, 'title', r.title, 'description', r.description, 'options', r.options, 'due_date', r.due_date,
    'status', r.status, 'chosen_option', r.chosen_option, 'target_version', r.target_version, 'created_at', r.created_at,
    'role', m.role, 'member_name', m.display_name,
    'my_response', (select jsonb_build_object('decision', x.decision, 'chosen_option', x.chosen_option, 'reason', x.reason,
                                             'responder_name', x.responder_name, 'responded_at', x.responded_at)
                    from public.validation_responses x where x.request_id = r.id and x.member_id = m.id and x.target_version = r.target_version limit 1));
end $$;

-- Réponse par lien personnel : la personne signe de son nom ; le lien, la date et la version sont enregistrés.
create or replace function public.token_validation_respond(p_token text, p_decision text, p_option text default null, p_reason text default '', p_name text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v public.access_tokens;
  m public.project_members;
begin
  v := public.resolve_access_token(p_token, 'validation');
  select * into m from public.project_members where id = v.member_id and status = 'active';
  if m.id is null then raise exception 'Lien invalide ou expiré' using errcode = '28000'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then
    raise exception 'Indiquez votre nom pour signer votre réponse' using errcode = '22023';
  end if;
  return public.bf_validation_respond(v.target_id, m, null, p_name, p_decision, p_option, p_reason, 'token', v.id);
end $$;

-- Mes réponses (intervenant connecté) : pour afficher ce que j'ai déjà validé ou refusé.
create or replace view public.portal_validation_responses with (security_barrier = true) as
select x.id, x.project_id, x.request_id, x.decision, x.chosen_option, x.reason, x.responder_name, x.target_version, x.responded_at
from public.validation_responses x
where x.user_id = auth.uid() or x.member_id in (select m.id from public.my_project_memberships(x.project_id) m);

-- -----------------------------------------------------------------------------
-- Choix des finitions (§ 10.2) : le client choisit une option publiée, tant que l'entreprise n'a pas confirmé.
-- -----------------------------------------------------------------------------
create or replace function public.choose_finish_option(p_choice uuid, p_option uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  c public.finish_choices;
  o public.finish_options;
  v_name text;
begin
  if auth.uid() is null then raise exception 'Accès refusé' using errcode = '42501'; end if;
  select * into c from public.finish_choices where id = p_choice for update;
  if c.id is null or coalesce(public.my_project_role(c.project_id)::text, '') <> 'client' then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if c.status not in ('published', 'chosen') then
    raise exception 'Ce choix n''est plus modifiable' using errcode = '22023';
  end if;
  select * into o from public.finish_options where id = p_option and choice_id = c.id;
  if o.id is null then raise exception 'Option inconnue' using errcode = '22023'; end if;
  select coalesce(nullif(pr.full_name, ''), pr.email) into v_name from public.profiles pr where pr.id = auth.uid();
  update public.finish_choices set chosen_option_id = o.id, chosen_at = now(), chosen_by_name = coalesce(v_name, ''), status = 'chosen' where id = c.id;
  perform public.audit(c.org_id, c.project_id, 'finish_chosen', 'finish_choice', c.id,
                       jsonb_build_object('chosen_option_id', c.chosen_option_id),
                       jsonb_build_object('chosen_option_id', o.id, 'label', o.label, 'price_delta', o.price_delta));
  return jsonb_build_object('chosen_option_id', o.id, 'chosen_at', now(), 'price_delta', o.price_delta);
end $$;
comment on function public.choose_finish_option(uuid, uuid) is 'Choix daté d''une option de finition par le client du chantier.';
drop trigger if exists finish_choices_audit on public.finish_choices;
create trigger finish_choices_audit after insert or update or delete on public.finish_choices for each row execute function public.audit_row();

-- -----------------------------------------------------------------------------
-- PV de réunion publiés, vus par les intervenants du chantier (hors agent immobilier)
-- -----------------------------------------------------------------------------
create or replace view public.portal_meeting_minutes with (security_barrier = true) as
select mm.id, mm.project_id, mm.number, mm.meeting_date, mm.attendees, mm.decisions,
       (select coalesce(jsonb_agg(jsonb_build_object('text', a->>'text', 'due_date', a->>'due_date', 'assignee', a->>'assignee_name')), '[]'::jsonb)
        from jsonb_array_elements(mm.actions) a) as actions
from public.meeting_minutes mm
where mm.status = 'published'
  and public.my_project_role(mm.project_id) in ('client', 'architect', 'project_manager', 'general_contractor', 'subcontractor', 'coordinator', 'engineer');

-- -----------------------------------------------------------------------------
-- Messagerie : un message porte toujours son auteur ; chaque message prévient les personnes du fil.
-- -----------------------------------------------------------------------------
create or replace function public.message_author()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  new.author_id := auth.uid();
  if new.author_id is not null then
    select coalesce(nullif(pr.full_name, ''), pr.email, '') into v_name from public.profiles pr where pr.id = new.author_id;
    new.author_name := coalesce(v_name, '');
    if not coalesce(public.is_org_staff(new.org_id), false) then
      select m.id into new.author_member_id from public.my_project_memberships(new.project_id) m limit 1;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists messages_z_author on public.messages;
-- Après bf_fill_org (ordre alphabétique des triggers : messages_fill_org puis messages_z_author).
create trigger messages_z_author before insert on public.messages for each row execute function public.message_author();

create or replace function public.message_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_project text;
  r record;
begin
  select p.name into v_project from public.projects p where p.id = new.project_id;
  -- Message d'un intervenant : le responsable du chantier est prévenu.
  if new.author_member_id is not null then
    for r in select distinct u as user_id from unnest(array[(select manager_user_id from public.projects where id = new.project_id)]) u where u is not null loop
      perform public.bf_notify(new.org_id, new.project_id, r.user_id, 'message', 'Nouveau message — ' || coalesce(v_project, ''), left(new.author_name || ' : ' || new.body, 180),
                               '/app/chantiers/' || new.project_id || '/echanges');
    end loop;
  -- Message de l'entreprise dans un fil privé ou la rubrique du client : le destinataire est prévenu.
  elsif new.thread <> 'internal' then
    for r in
      select pm.user_id from public.project_members pm
      where pm.project_id = new.project_id and pm.status = 'active' and pm.user_id is not null
        and ((new.member_id is not null and pm.id = new.member_id)
          or (new.member_id is null and new.thread = 'client_questions' and pm.role = 'client'))
    loop
      perform public.bf_notify(new.org_id, new.project_id, r.user_id, 'message', 'Nouveau message — ' || coalesce(v_project, ''), left(new.author_name || ' : ' || new.body, 180),
                               '/espace/' || new.project_id || '/messages');
    end loop;
  end if;
  return null;
end $$;
drop trigger if exists messages_notify on public.messages;
create trigger messages_notify after insert on public.messages for each row execute function public.message_notify();

-- Une demande de validation publiée prévient les validateurs qui ont un compte.
create or replace function public.validation_request_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if new.status = 'pending' and (tg_op = 'INSERT' or old.status is distinct from 'pending' or old.target_version is distinct from new.target_version) then
    for r in select pm.user_id from public.project_members pm
             where pm.project_id = new.project_id and pm.status = 'active' and pm.user_id is not null and pm.role = any (new.required_roles) loop
      perform public.bf_notify(new.org_id, new.project_id, r.user_id, 'validation', 'Validation demandée : ' || new.title,
                               case when new.due_date is not null then 'Réponse attendue pour le ' || to_char(new.due_date, 'DD/MM/YYYY') else '' end,
                               '/espace/' || new.project_id || '/validations');
    end loop;
  end if;
  if tg_op = 'INSERT' and new.created_by is null then
    update public.validation_requests set created_by = auth.uid() where id = new.id and auth.uid() is not null;
  end if;
  return null;
end $$;
drop trigger if exists validation_requests_notify on public.validation_requests;
create trigger validation_requests_notify after insert or update on public.validation_requests for each row execute function public.validation_request_notify();

notify pgrst, 'reload schema';
