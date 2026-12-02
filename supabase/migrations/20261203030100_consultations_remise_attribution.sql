-- =============================================================================
-- BuildFlow v2 — CONSULTATIONS : lien personnel, remise de prix sans compte, questions,
-- demande de modification d'une offre, attribution et bon de commande (§ 4 et 5.4).
--
-- Règles tenues ici (docs/MODULES.md, « Écrire une fonction sans ouvrir de brèche ») :
--   - une fonction token_* ne connaît que l'invitation portée par SON jeton : elle ne prend jamais d'identifiant
--     d'appel d'offres, d'invitation ou de sous-traitant en argument ;
--   - elle ne rend jamais un prix de vente, ni l'offre ou le nom d'un autre consulté ;
--   - les fonctions du personnel vérifient elles-mêmes le droit de l'appelant, avec coalesce(..., false).
-- Rejouable.
-- =============================================================================

-- Offre « en vigueur » d'une invitation : la dernière version remise, hors demandes de modification
-- en attente ou refusées et hors versions remplacées. Une offre non retenue à l'attribution reste l'offre en vigueur.
create or replace function public.consultations_current_offer(p_invitation uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select o.id from public.tender_offers o
  where o.invitation_id = p_invitation
    and (o.status in ('submitted', 'late', 'accepted')
         or (o.status = 'rejected' and (o.replaces_offer_id is null
             or exists (select 1 from public.tender_offers r where r.id = o.replaces_offer_id and r.status = 'replaced'))))
  order by o.version desc limit 1;
$$;
comment on function public.consultations_current_offer(uuid) is '[interne] Offre en vigueur d''une invitation (dernière version valable).';

-- Invitation portée par un jeton « tender_offer ».
create or replace function public.consultations_token_invitation(p_token text)
returns public.tender_invitations language plpgsql security definer set search_path = public as $$
declare
  v public.access_tokens;
  v_inv public.tender_invitations;
begin
  v := public.resolve_access_token(p_token, 'tender_offer');
  select * into v_inv from public.tender_invitations
  where id = v.target_id and org_id = v.org_id and coalesce(v.target_type, '') = 'tender_invitation';
  if v_inv.id is null then
    raise exception 'Lien invalide ou expiré' using errcode = '28000';
  end if;
  return v_inv;
end $$;
comment on function public.consultations_token_invitation(text) is '[interne] Invitation visée par un jeton de remise de prix.';

-- -----------------------------------------------------------------------------
-- 1. Lien personnel d'un consulté (§ 4.4). Rend le jeton EN CLAIR une seule fois.
--    Demander le lien, c'est inviter : l'invitation passe à « invited », l'appel d'offres à « sent ».
--    Un nouveau lien ne révoque pas les précédents (celui déjà envoyé doit continuer d'ouvrir).
-- -----------------------------------------------------------------------------
create or replace function public.tender_invite_link(p_invitation uuid)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare
  v_inv public.tender_invitations;
  v_t public.tenders;
  v_token text := encode(gen_random_bytes(24), 'hex');
  v_id uuid;
begin
  select * into v_inv from public.tender_invitations where id = p_invitation;
  if v_inv.id is null or not coalesce(public.can_edit_costs(v_inv.org_id), false) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  select * into v_t from public.tenders where id = v_inv.tender_id;
  if v_t.status in ('cancelled', 'awarded') then
    raise exception 'Cet appel d''offres est clos : plus aucun lien ne peut être créé' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.tender_items where tender_id = v_t.id) then
    raise exception 'Ajoutez au moins un poste avant d''inviter un sous-traitant' using errcode = 'P0001';
  end if;
  insert into public.access_tokens (org_id, project_id, partner_id, purpose, target_type, target_id, token_hash, expires_at, created_by)
  values (v_inv.org_id, v_inv.project_id, v_inv.partner_id, 'tender_offer', 'tender_invitation', v_inv.id,
          encode(digest(v_token, 'sha256'), 'hex'), greatest(coalesce(v_t.deadline, now()), now()) + interval '45 days', auth.uid())
  returning id into v_id;
  update public.tender_invitations
     set access_token_id = v_id,
         status = case when status = 'draft' then 'invited' else status end,
         sent_at = coalesce(sent_at, now())
   where id = v_inv.id;
  if v_t.status = 'draft' then
    update public.tenders set status = 'sent', sent_at = now(), sent_by = auth.uid() where id = v_t.id;
  end if;
  return v_token;
end $$;
comment on function public.tender_invite_link(uuid) is 'Crée le lien personnel d''un sous-traitant consulté et rend son jeton en clair, une seule fois. Réservé à qui modifie les prix des sous-traitants.';

-- -----------------------------------------------------------------------------
-- 2. Ce que voit le sous-traitant par son lien (§ 4.3) : la description commune, jamais un prix de vente,
--    jamais l'offre ni le nom d'un autre consulté.
-- -----------------------------------------------------------------------------
create or replace function public.token_consultations_get(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_inv public.tender_invitations;
  v_t public.tenders;
  v_offer_id uuid;
  v_pending_id uuid;
  v_open boolean;
  v_shown_status text;
begin
  v_inv := public.consultations_token_invitation(p_token);
  select * into v_t from public.tenders where id = v_inv.tender_id;
  if v_t.status = 'draft' then
    raise exception 'Lien invalide ou expiré' using errcode = '28000';
  end if;
  if v_inv.viewed_at is null then
    update public.tender_invitations
       set viewed_at = now(), status = case when status = 'invited' then 'viewed' else status end
     where id = v_inv.id
    returning * into v_inv;
  end if;
  v_offer_id := public.consultations_current_offer(v_inv.id);
  select id into v_pending_id from public.tender_offers
   where invitation_id = v_inv.id and status = 'change_requested' order by version desc limit 1;
  v_open := v_t.status = 'sent';
  -- Le résultat n'est montré au sous-traitant qu'une fois que l'entrepreneur a décidé de le prévenir (§ 4.9).
  v_shown_status := case
    when v_inv.status = 'awarded' then 'awarded'
    when v_inv.status = 'not_retained' and v_inv.not_retained_notified_at is not null then 'not_retained'
    when v_inv.status = 'not_retained' then 'submitted'
    else v_inv.status end;

  return jsonb_build_object(
    'tender', jsonb_build_object(
      'title', v_t.title, 'number', v_t.number, 'description', v_t.description, 'deadline', v_t.deadline,
      'open', v_open, 'cancelled', v_t.status = 'cancelled', 'late_now', v_open and v_t.deadline is not null and now() > v_t.deadline,
      'partial_allowed', v_t.partial_allowed, 'public_qa', v_t.public_qa, 'clauses_acceptance_required', v_t.clauses_acceptance_required),
    'lot', (select jsonb_build_object('code', l.code, 'name', l.name) from public.lots l where l.id = v_t.lot_id),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
        'id', ti.id, 'code', ti.code, 'label', ti.label, 'unit', ti.unit, 'quantity', ti.quantity, 'description', ti.description)
        order by ti.position, ti.code) from public.tender_items ti where ti.tender_id = v_t.id), '[]'::jsonb),
    'clauses', coalesce((select jsonb_agg(jsonb_build_object('category', c.category, 'title', c.title, 'body', c.body) order by c.position, c.title)
        from public.tender_clauses tc join public.clauses c on c.id = tc.clause_id where tc.tender_id = v_t.id), '[]'::jsonb),
    -- Matrice des interfaces (§ 5.2) : les lignes du chantier, avec la marque « vous » sur celles du métier du lot ou du consulté.
    'interfaces', coalesce((select jsonb_agg(jsonb_build_object(
        'label', it.label, 'responsible', it.responsible, 'note', it.note,
        'trades', coalesce((select jsonb_agg(tr.label order by tr.position) from public.trades tr where tr.id = any(it.trade_ids)), '[]'::jsonb),
        'mine', it.responsible = 'each_subcontractor'
                or (it.responsible = 'trades' and (
                     (select l.trade_id from public.lots l where l.id = v_t.lot_id) = any(it.trade_ids)
                     or exists (select 1 from public.partner_trades pt where pt.partner_id = v_inv.partner_id and pt.trade_id = any(it.trade_ids)))))
        order by it.position, it.label)
        from public.interface_tasks it where it.project_id = v_t.project_id), '[]'::jsonb),
    'invitation', jsonb_build_object(
      'status', v_shown_status, 'clauses_accepted_at', v_inv.clauses_accepted_at, 'clauses_accepted_by', v_inv.clauses_accepted_by,
      'declined_reason', v_inv.declined_reason),
    'offer', (select jsonb_build_object(
        'version', o.version, 'status', case when o.status = 'rejected' and v_shown_status <> 'not_retained' then 'submitted' else o.status end,
        'is_late', o.is_late, 'is_partial', o.is_partial, 'submitted_at', o.submitted_at,
        'submitted_by_name', o.submitted_by_name, 'lead_time_days', o.lead_time_days, 'available_from', o.available_from,
        'availability_note', o.availability_note, 'global_discount', o.global_discount, 'comment', o.comment, 'total', o.total,
        'items', coalesce((select jsonb_agg(jsonb_build_object(
            'tender_item_id', oi.tender_item_id, 'unit_price', oi.unit_price, 'not_quoted', oi.not_quoted, 'remark', oi.remark,
            'quantity_issue', oi.quantity_issue, 'variant_label', oi.variant_label, 'variant_unit_price', oi.variant_unit_price))
            from public.tender_offer_items oi where oi.offer_id = o.id), '[]'::jsonb))
      from public.tender_offers o where o.id = v_offer_id),
    'change_request', (select jsonb_build_object('version', o.version, 'submitted_at', o.submitted_at, 'total', o.total)
      from public.tender_offers o where o.id = v_pending_id),
    -- Questions : les siennes ; en mode marché public, aussi les réponses données aux autres, sans dire qui demande (§ 4.5).
    'questions', coalesce((select jsonb_agg(jsonb_build_object(
        'id', q.id, 'question', q.question, 'asked_at', q.asked_at, 'answer', q.answer, 'answered_at', q.answered_at,
        'tender_item_id', q.tender_item_id, 'mine', q.invitation_id = v_inv.id) order by q.asked_at)
        from public.tender_questions q
        where q.tender_id = v_t.id
          and (q.invitation_id = v_inv.id or (v_t.public_qa and q.answered_at is not null))), '[]'::jsonb));
end $$;
comment on function public.token_consultations_get(text) is 'Lien de remise de prix : description commune de la consultation, clauses, interfaces, sa propre offre et ses questions. Aucun prix de vente, aucune donnée d''un autre consulté.';

-- -----------------------------------------------------------------------------
-- 3. Acceptation formelle des clauses (§ 5.3) : horodatée, fait preuve.
-- -----------------------------------------------------------------------------
create or replace function public.token_consultations_accept_clauses(p_token text, p_name text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_inv public.tender_invitations;
  v_name text := btrim(coalesce(p_name, ''));
begin
  v_inv := public.consultations_token_invitation(p_token);
  if length(v_name) < 2 then
    raise exception 'Indiquez votre nom pour accepter les clauses' using errcode = 'P0001';
  end if;
  if v_inv.clauses_accepted_at is null then
    update public.tender_invitations set clauses_accepted_at = now(), clauses_accepted_by = left(v_name, 120) where id = v_inv.id
    returning * into v_inv;
    perform public.audit(v_inv.org_id, v_inv.project_id, 'clauses_accepted', 'tender_invitations', v_inv.id, null,
                         jsonb_build_object('accepted_at', v_inv.clauses_accepted_at, 'accepted_by', v_inv.clauses_accepted_by), 'token', left(v_name, 120));
  end if;
  return jsonb_build_object('clauses_accepted_at', v_inv.clauses_accepted_at, 'clauses_accepted_by', v_inv.clauses_accepted_by);
end $$;

-- -----------------------------------------------------------------------------
-- 4. Remise de prix (§ 4.3, 4.4, 4.9). Une offre remise n'est jamais modifiée : une seconde remise
--    devient une demande de modification, que l'entrepreneur accepte ou refuse.
--    p_offer : { submitted_by_name, lead_time_days, available_from, availability_note, comment, global_discount,
--                items: [{ tender_item_id, unit_price, not_quoted, remark, quantity_issue, variant_label, variant_unit_price }] }
-- -----------------------------------------------------------------------------
create or replace function public.token_consultations_submit(p_token text, p_offer jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_inv public.tender_invitations;
  v_t public.tenders;
  v_current uuid;
  v_version integer;
  v_id uuid;
  v_name text := btrim(coalesce(p_offer->>'submitted_by_name', ''));
  v_lead integer;
  v_discount numeric := coalesce(nullif(p_offer->>'global_discount', '')::numeric, 0);
  v_items jsonb := coalesce(p_offer->'items', '[]'::jsonb);
  v_expected integer;
  v_quoted integer;
  v_total numeric;
  v_late boolean;
  v_partial boolean;
  v_status text;
begin
  v_inv := public.consultations_token_invitation(p_token);
  select * into v_t from public.tenders where id = v_inv.tender_id;
  if v_t.status <> 'sent' then
    raise exception 'Cette consultation est clôturée : la remise de prix n''est plus possible' using errcode = 'P0001';
  end if;
  if v_t.clauses_acceptance_required and v_inv.clauses_accepted_at is null then
    raise exception 'Les clauses doivent être acceptées avant de remettre prix' using errcode = 'P0001';
  end if;
  if length(v_name) < 2 then
    raise exception 'Indiquez le nom de la personne qui remet l''offre' using errcode = 'P0001';
  end if;
  if coalesce(p_offer->>'lead_time_days', '') !~ '^\d{1,4}$' then
    raise exception 'Le délai d''intervention (en jours) est obligatoire' using errcode = 'P0001';
  end if;
  v_lead := (p_offer->>'lead_time_days')::integer;
  if v_discount < 0 then
    raise exception 'La remise globale ne peut pas être négative' using errcode = 'P0001';
  end if;
  if jsonb_typeof(v_items) <> 'array' then
    raise exception 'Offre illisible' using errcode = 'P0001';
  end if;
  -- Chaque ligne vise un poste de CETTE consultation, une seule fois, avec un prix positif.
  if exists (select 1 from jsonb_array_elements(v_items) e
             where not exists (select 1 from public.tender_items ti where ti.tender_id = v_t.id and ti.id::text = e->>'tender_item_id')) then
    raise exception 'Un poste de l''offre n''appartient pas à cette consultation' using errcode = 'P0001';
  end if;
  if (select count(*) from jsonb_array_elements(v_items)) <> (select count(distinct e->>'tender_item_id') from jsonb_array_elements(v_items) e) then
    raise exception 'Un poste figure deux fois dans l''offre' using errcode = 'P0001';
  end if;
  if exists (select 1 from jsonb_array_elements(v_items) e
             where coalesce(nullif(e->>'unit_price', '')::numeric, 0) < 0 or coalesce(nullif(e->>'variant_unit_price', '')::numeric, 0) < 0) then
    raise exception 'Un prix ne peut pas être négatif' using errcode = 'P0001';
  end if;
  select count(*) into v_expected from public.tender_items where tender_id = v_t.id;
  select count(*) into v_quoted from jsonb_array_elements(v_items) e
   where nullif(e->>'unit_price', '') is not null and not coalesce((e->>'not_quoted')::boolean, false);
  if v_quoted = 0 then
    raise exception 'Indiquez au moins un prix unitaire' using errcode = 'P0001';
  end if;
  v_partial := v_quoted < v_expected;
  if v_partial and not v_t.partial_allowed then
    raise exception 'Tous les postes doivent être chiffrés : l''offre partielle n''est pas autorisée pour cette consultation' using errcode = 'P0001';
  end if;

  select coalesce(sum(ti.quantity * (e->>'unit_price')::numeric), 0) into v_total
    from jsonb_array_elements(v_items) e join public.tender_items ti on ti.id::text = e->>'tender_item_id'
   where nullif(e->>'unit_price', '') is not null and not coalesce((e->>'not_quoted')::boolean, false);
  v_total := round(v_total - v_discount, 2);
  v_late := v_t.deadline is not null and now() > v_t.deadline;

  v_current := public.consultations_current_offer(v_inv.id);
  if v_current is not null and exists (select 1 from public.tender_offers where invitation_id = v_inv.id and status = 'change_requested') then
    raise exception 'Une demande de modification est déjà en attente de réponse' using errcode = 'P0001';
  end if;
  select coalesce(max(version), 0) + 1 into v_version from public.tender_offers where invitation_id = v_inv.id;
  v_status := case when v_current is not null then 'change_requested' when v_late then 'late' else 'submitted' end;

  insert into public.tender_offers (org_id, project_id, tender_id, invitation_id, partner_id, version, status, is_late, is_partial,
      submitted_by_name, lead_time_days, available_from, availability_note, global_discount, comment, total, replaces_offer_id)
  values (v_inv.org_id, v_inv.project_id, v_t.id, v_inv.id, v_inv.partner_id, v_version, v_status, v_late, v_partial,
      left(v_name, 120), v_lead, nullif(p_offer->>'available_from', '')::date, left(coalesce(p_offer->>'availability_note', ''), 500),
      v_discount, left(coalesce(p_offer->>'comment', ''), 4000), v_total, v_current)
  returning id into v_id;

  insert into public.tender_offer_items (org_id, project_id, offer_id, tender_item_id, unit_price, not_quoted, remark, quantity_issue, variant_label, variant_unit_price)
  select v_inv.org_id, v_inv.project_id, v_id, ti.id,
         case when coalesce((e->>'not_quoted')::boolean, false) then null else nullif(e->>'unit_price', '')::numeric end,
         coalesce((e->>'not_quoted')::boolean, false) or nullif(e->>'unit_price', '') is null,
         left(coalesce(e->>'remark', ''), 1000), left(coalesce(e->>'quantity_issue', ''), 500),
         left(coalesce(e->>'variant_label', ''), 500), nullif(e->>'variant_unit_price', '')::numeric
    from jsonb_array_elements(v_items) e join public.tender_items ti on ti.id::text = e->>'tender_item_id';
  -- Les postes absents de l'envoi sont notés « non chiffrés » : le comparatif les montre comme oubliés.
  insert into public.tender_offer_items (org_id, project_id, offer_id, tender_item_id, unit_price, not_quoted)
  select v_inv.org_id, v_inv.project_id, v_id, ti.id, null, true
    from public.tender_items ti
   where ti.tender_id = v_t.id and not exists (select 1 from public.tender_offer_items oi where oi.offer_id = v_id and oi.tender_item_id = ti.id);

  if v_current is null then
    update public.tender_invitations set status = 'submitted' where id = v_inv.id;
  end if;

  -- Une tâche pour le conducteur de travaux, sans doublon tant qu'elle est ouverte.
  if not exists (select 1 from public.tasks where ref_type = 'tender' and ref_id = v_t.id and status = 'open' and origin = 'tender') then
    insert into public.tasks (org_id, project_id, title, detail, assignee_role, priority, origin, ref_type, ref_id)
    values (v_inv.org_id, v_inv.project_id,
            case when v_current is null then 'Offre reçue : ' else 'Demande de modification d''offre : ' end || v_t.title,
            (select name from public.partners where id = v_inv.partner_id), 'works_manager', 'normal', 'tender', 'tender', v_t.id);
  end if;

  return jsonb_build_object('status', v_status, 'version', v_version, 'total', v_total, 'is_late', v_late, 'is_partial', v_partial);
end $$;
comment on function public.token_consultations_submit(text, jsonb) is 'Remise de prix par lien personnel. Après une première remise, crée une demande de modification soumise à l''accord de l''entrepreneur.';

-- -----------------------------------------------------------------------------
-- 5. Décliner la consultation.
-- -----------------------------------------------------------------------------
create or replace function public.token_consultations_decline(p_token text, p_reason text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_inv public.tender_invitations;
begin
  v_inv := public.consultations_token_invitation(p_token);
  if public.consultations_current_offer(v_inv.id) is not null then
    raise exception 'Une offre a déjà été remise : contactez l''entrepreneur pour la retirer' using errcode = 'P0001';
  end if;
  if (select status from public.tenders where id = v_inv.tender_id) <> 'sent' then
    raise exception 'Cette consultation est clôturée' using errcode = 'P0001';
  end if;
  update public.tender_invitations set status = 'declined', declined_reason = left(coalesce(p_reason, ''), 500) where id = v_inv.id;
  return jsonb_build_object('status', 'declined');
end $$;

-- -----------------------------------------------------------------------------
-- 6. Poser une question (§ 4.5).
-- -----------------------------------------------------------------------------
create or replace function public.token_consultations_ask(p_token text, p_question text, p_tender_item uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_inv public.tender_invitations;
  v_t public.tenders;
  v_q text := btrim(coalesce(p_question, ''));
  v_id uuid;
begin
  v_inv := public.consultations_token_invitation(p_token);
  select * into v_t from public.tenders where id = v_inv.tender_id;
  if v_t.status <> 'sent' then
    raise exception 'Cette consultation est clôturée' using errcode = 'P0001';
  end if;
  if length(v_q) < 3 then
    raise exception 'Écrivez votre question' using errcode = 'P0001';
  end if;
  if (select count(*) from public.tender_questions where invitation_id = v_inv.id) >= 50 then
    raise exception 'Trop de questions pour cette consultation : contactez l''entrepreneur' using errcode = 'P0001';
  end if;
  if p_tender_item is not null and not exists (select 1 from public.tender_items where id = p_tender_item and tender_id = v_t.id) then
    p_tender_item := null;
  end if;
  insert into public.tender_questions (org_id, project_id, tender_id, invitation_id, tender_item_id, question)
  values (v_inv.org_id, v_inv.project_id, v_t.id, v_inv.id, p_tender_item, left(v_q, 2000))
  returning id into v_id;
  if not exists (select 1 from public.tasks where ref_type = 'tender_question' and ref_id = v_t.id and status = 'open') then
    insert into public.tasks (org_id, project_id, title, detail, assignee_role, priority, origin, ref_type, ref_id)
    values (v_inv.org_id, v_inv.project_id, 'Question d''un sous-traitant : ' || v_t.title, left(v_q, 200), 'works_manager', 'normal', 'tender', 'tender_question', v_t.id);
  end if;
  return jsonb_build_object('id', v_id);
end $$;

-- -----------------------------------------------------------------------------
-- 7. Demande de modification d'une offre (§ 4.9) : acceptée, la nouvelle version remplace l'ancienne ;
--    refusée, l'offre d'origine reste valable. Les deux restent dans l'historique.
--    Droits de l'appelant (pas de « security definer ») + contrôle explicite.
-- -----------------------------------------------------------------------------
create or replace function public.tender_decide_change(p_offer uuid, p_accept boolean)
returns void language plpgsql set search_path = public as $$
declare
  v_o public.tender_offers;
begin
  select * into v_o from public.tender_offers where id = p_offer;
  if v_o.id is null or not coalesce(public.can_edit_costs(v_o.org_id), false) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if v_o.status <> 'change_requested' then
    raise exception 'Cette offre n''est pas une demande de modification en attente' using errcode = 'P0001';
  end if;
  if (select status from public.tenders where id = v_o.tender_id) = 'awarded' then
    raise exception 'La consultation est déjà attribuée' using errcode = 'P0001';
  end if;
  if p_accept then
    update public.tender_offers set status = 'replaced', decided_at = now(), decided_by = auth.uid() where id = v_o.replaces_offer_id;
    update public.tender_offers set status = case when is_late then 'late' else 'submitted' end, decided_at = now(), decided_by = auth.uid() where id = v_o.id;
  else
    update public.tender_offers set status = 'rejected', decided_at = now(), decided_by = auth.uid() where id = v_o.id;
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 8. Attribution (§ 4.7, 5.4) : l'offre retenue, les autres non retenues (personne n'est prévenu d'office),
--    le sous-traitant retenu sur le lot, le bon de commande en brouillon (rien n'est envoyé), les documents
--    exigés pour ce sous-traitant sur ce chantier, et, en option, le coût budgété des postes aligné sur les prix retenus.
--    Rend l'identifiant du bon de commande (ou null).
-- -----------------------------------------------------------------------------
create or replace function public.tender_award(p_offer uuid, p_create_order boolean default true, p_update_budget boolean default true, p_document_kinds text[] default '{}')
returns uuid language plpgsql set search_path = public as $$
declare
  v_o public.tender_offers;
  v_t public.tenders;
  v_po uuid;
  v_kind text;
  v_doc uuid;
  v_code text;
begin
  select * into v_o from public.tender_offers where id = p_offer;
  if v_o.id is null or not coalesce(public.can_edit_costs(v_o.org_id), false) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  select * into v_t from public.tenders where id = v_o.tender_id;
  if v_t.status in ('awarded', 'cancelled') then
    raise exception 'Cette consultation est déjà attribuée ou annulée' using errcode = 'P0001';
  end if;
  if v_o.status not in ('submitted', 'late') then
    raise exception 'Seule une offre remise et en vigueur peut être retenue' using errcode = 'P0001';
  end if;

  update public.tender_offers set status = 'accepted', decided_at = now(), decided_by = auth.uid() where id = v_o.id;
  update public.tender_offers set status = 'rejected', decided_at = now(), decided_by = auth.uid()
   where tender_id = v_t.id and id <> v_o.id and status in ('submitted', 'late', 'change_requested');
  update public.tender_invitations set status = 'awarded' where id = v_o.invitation_id;
  update public.tender_invitations set status = 'not_retained'
   where tender_id = v_t.id and id <> v_o.invitation_id and status in ('submitted', 'viewed', 'invited');
  update public.tenders set status = 'awarded', awarded_offer_id = v_o.id, awarded_at = now(), awarded_by = auth.uid() where id = v_t.id;
  if v_t.lot_id is not null then
    update public.lots set awarded_partner_id = v_o.partner_id where id = v_t.lot_id;
  end if;

  if p_update_budget then
    update public.items i set cost_price = oi.unit_price
      from public.tender_offer_items oi join public.tender_items ti on ti.id = oi.tender_item_id
     where oi.offer_id = v_o.id and ti.item_id = i.id and oi.unit_price is not null and not oi.not_quoted;
  end if;

  if p_create_order then
    select coalesce(nullif(p.code, ''), 'CH') into v_code from public.projects p where p.id = v_o.project_id;
    insert into public.purchase_orders (org_id, project_id, lot_id, partner_id, tender_offer_id, kind, number, title, amount, status, created_by)
    values (v_o.org_id, v_o.project_id, v_t.lot_id, v_o.partner_id, v_o.id, 'subcontract',
            'BC-' || v_code || '-' || lpad(((select count(*) from public.purchase_orders where project_id = v_o.project_id) + 1)::text, 2, '0'),
            v_t.title, v_o.total, 'draft', auth.uid())
    returning id into v_po;
    insert into public.purchase_order_items (org_id, project_id, purchase_order_id, item_id, label, unit, quantity, unit_price, position)
    select v_o.org_id, v_o.project_id, v_po, ti.item_id, ti.label, ti.unit, ti.quantity, oi.unit_price, ti.position
      from public.tender_offer_items oi join public.tender_items ti on ti.id = oi.tender_item_id
     where oi.offer_id = v_o.id and oi.unit_price is not null and not oi.not_quoted;
    if v_o.global_discount > 0 then
      insert into public.purchase_order_items (org_id, project_id, purchase_order_id, label, unit, quantity, unit_price, position)
      values (v_o.org_id, v_o.project_id, v_po, 'Remise globale', 'fft', 1, -v_o.global_discount, 100000);
    end if;
  end if;

  -- Documents exigés (§ 5.4) : un document déjà validé et non expiré de la fiche du sous-traitant est repris tel quel.
  foreach v_kind in array coalesce(p_document_kinds, '{}') loop
    v_doc := null;
    select d.id into v_doc from public.partner_documents d
     where d.partner_id = v_o.partner_id and d.org_id = v_o.org_id and d.kind = v_kind and d.status = 'validated'
       and (d.expires_at is null or d.expires_at >= current_date)
     order by d.expires_at desc nulls first limit 1;
    insert into public.document_requirements (org_id, project_id, partner_id, kind, status, partner_document_id)
    values (v_o.org_id, v_o.project_id, v_o.partner_id, v_kind, case when v_doc is null then 'requested' else 'validated' end, v_doc)
    on conflict (project_id, partner_id, kind) do nothing;
  end loop;

  update public.tasks set status = 'done', done_at = now() where ref_id = v_t.id and ref_type in ('tender', 'tender_question') and status = 'open';
  return v_po;
end $$;
comment on function public.tender_award(uuid, boolean, boolean, text[]) is 'Retient une offre : statuts, sous-traitant du lot, bon de commande en brouillon, documents exigés. Rien n''est envoyé au sous-traitant.';

notify pgrst, 'reload schema';
