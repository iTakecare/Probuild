-- =============================================================================
-- Devis : emplacement et métré d'un poste. Consultations : attribution annulable, sous-traitant retenu dans l'équipe.
--   1. Un poste porte son emplacement (« ch2 », « WC ») à part de son intitulé, et le détail du métré qui donne
--      sa quantité (lignes longueur × largeur × hauteur × nombre, en plus ou en moins).
--   2. Retenir une offre inscrit le sous-traitant dans l'équipe du chantier, sur le lot attribué.
--   3. Une attribution s'annule : la consultation est rouverte, les offres et les consultés retrouvent leur état,
--      le coût budgété d'avant revient, le bon de commande est annulé, le sous-traitant quitte l'équipe s'il y était
--      entré par l'attribution. On peut alors consulter d'autres entreprises et attribuer à nouveau.
--   4. Le sous-traitant retenu est prévenu par un message que l'entreprise envoie : on en garde la date.
-- Rejouable : colonnes ajoutées si absentes, fonctions remplacées. Rien n'est supprimé ni réécrit dans l'existant.
-- =============================================================================

-- ----- 1. Postes -----
alter table public.items add column if not exists location text not null default '';
alter table public.items add column if not exists measure jsonb;
comment on column public.items.location is 'Emplacement du poste dans le chantier (pièce, étage, façade), affiché après l''intitulé.';
comment on column public.items.measure is 'Détail du métré qui donne la quantité : { rows: [{ label, count, a, b, c, minus }] }.';

-- ----- 2. Traces de l'attribution -----
alter table public.project_members add column if not exists source text not null default '';
comment on column public.project_members.source is '« award » : entré dans l''équipe par l''attribution d''un lot (il en sort si l''attribution est annulée).';
alter table public.tender_invitations add column if not exists awarded_notified_at timestamptz;
alter table public.tender_invitations add column if not exists status_before_award text;
alter table public.tender_offers add column if not exists status_before_award text;
alter table public.tenders add column if not exists reopened_at timestamptz;
alter table public.tenders add column if not exists reopened_reason text not null default '';
comment on column public.tender_invitations.awarded_notified_at is 'Date à laquelle le sous-traitant retenu a été prévenu.';
comment on column public.tenders.reopened_at is 'Dernière annulation d''attribution : la consultation a été rouverte.';

-- ----- 3. Équipe du chantier : le sous-traitant retenu y entre, et en sort si l'attribution est annulée -----
-- « security definer » : l'équipe s'écrit avec le droit de modifier le chantier, que tout attributeur n'a pas forcément.
-- La fonction vérifie donc elle-même que l'appelant peut attribuer dans cette entreprise.
create or replace function public.bf_award_team_sync(p_tender uuid, p_partner uuid, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_t public.tenders;
  v_p public.partners;
  v_m public.project_members;
  v_trade uuid;
begin
  select * into v_t from public.tenders where id = p_tender;
  if v_t.id is null or not coalesce(public.can_edit_costs(v_t.org_id), false) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  select * into v_p from public.partners where id = p_partner and org_id = v_t.org_id;
  if v_p.id is null then return; end if;
  select * into v_m from public.project_members
   where project_id = v_t.project_id and partner_id = p_partner and role = 'subcontractor'
   order by (status <> 'removed') desc, created_at limit 1;

  if p_on then
    select trade_id into v_trade from public.lots where id = v_t.lot_id;
    if v_m.id is null then
      insert into public.project_members (org_id, project_id, role, partner_id, member_org_id, display_name, email, phone, trade_id, status, source, created_by)
      values (v_t.org_id, v_t.project_id, 'subcontractor', v_p.id, v_p.linked_org_id, v_p.name, coalesce(v_p.email, ''), coalesce(v_p.phone, ''), v_trade, 'active', 'award', auth.uid())
      returning * into v_m;
    elsif v_m.status = 'removed' then
      update public.project_members set status = 'active', source = 'award', trade_id = coalesce(trade_id, v_trade) where id = v_m.id;
    end if;
    if v_t.lot_id is not null then
      insert into public.project_member_lots (member_id, lot_id, org_id, project_id)
      values (v_m.id, v_t.lot_id, v_t.org_id, v_t.project_id) on conflict do nothing;
    end if;
  elsif v_m.id is not null then
    if v_t.lot_id is not null then
      delete from public.project_member_lots where member_id = v_m.id and lot_id = v_t.lot_id;
    end if;
    -- Il ne quitte l'équipe que s'il y est entré par une attribution et qu'il n'y tient plus rien.
    if v_m.source = 'award'
       and not exists (select 1 from public.project_member_lots where member_id = v_m.id)
       and not exists (select 1 from public.tenders t join public.tender_offers o on o.id = t.awarded_offer_id
                        where t.project_id = v_t.project_id and t.status = 'awarded' and t.id <> v_t.id and o.partner_id = p_partner) then
      update public.project_members set status = 'removed' where id = v_m.id;
    end if;
  end if;
end $$;
comment on function public.bf_award_team_sync(uuid, uuid, boolean) is 'Inscrit le sous-traitant retenu dans l''équipe du chantier (lot attribué), ou l''en retire quand l''attribution est annulée.';
revoke all on function public.bf_award_team_sync(uuid, uuid, boolean) from public, anon;
grant execute on function public.bf_award_team_sync(uuid, uuid, boolean) to authenticated;

-- ----- 4. Attribution : comme avant, plus l'état d'avant gardé (pour pouvoir annuler) et l'équipe du chantier -----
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

  -- L'état d'avant l'attribution reste lisible : c'est lui qu'une annulation rétablit.
  update public.tender_offers set status_before_award = status
   where tender_id = v_t.id and status in ('submitted', 'late', 'change_requested');
  update public.tender_invitations set status_before_award = status
   where tender_id = v_t.id and (id = v_o.invitation_id or status in ('submitted', 'viewed', 'invited'));

  update public.tender_offers set status = 'accepted', decided_at = now(), decided_by = auth.uid() where id = v_o.id;
  update public.tender_offers set status = 'rejected', decided_at = now(), decided_by = auth.uid()
   where tender_id = v_t.id and id <> v_o.id and status in ('submitted', 'late', 'change_requested');
  update public.tender_invitations set status = 'awarded', awarded_notified_at = null where id = v_o.invitation_id;
  update public.tender_invitations set status = 'not_retained'
   where tender_id = v_t.id and id <> v_o.invitation_id and status in ('submitted', 'viewed', 'invited');
  update public.tenders set status = 'awarded', awarded_offer_id = v_o.id, awarded_at = now(), awarded_by = auth.uid() where id = v_t.id;
  if v_t.lot_id is not null then
    update public.lots set awarded_partner_id = v_o.partner_id where id = v_t.lot_id;
  end if;

  -- Le coût prévu au devis, tel qu'il est au moment d'attribuer, reste lisible au comparatif (une seule fois par poste).
  update public.tender_items ti set budget_cost_before = i.cost_price
    from public.items i
   where ti.tender_id = v_t.id and i.id = ti.item_id and ti.budget_cost_before is null;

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

  -- Le sous-traitant retenu fait d'office partie de l'équipe du chantier, sur le lot attribué.
  perform public.bf_award_team_sync(v_t.id, v_o.partner_id, true);

  update public.tasks set status = 'done', done_at = now() where ref_id = v_t.id and ref_type in ('tender', 'tender_question') and status = 'open';
  return v_po;
end $$;
comment on function public.tender_award(uuid, boolean, boolean, text[]) is 'Retient une offre : statuts, sous-traitant du lot et de l''équipe, bon de commande en brouillon, documents exigés. Le message au sous-traitant est envoyé par l''entreprise.';

-- ----- 5. Annulation d'une attribution : la consultation est rouverte -----
create or replace function public.tender_unaward(p_tender uuid, p_reason text default '')
returns void language plpgsql set search_path = public as $$
declare
  v_t public.tenders;
  v_o public.tender_offers;
begin
  select * into v_t from public.tenders where id = p_tender;
  if v_t.id is null or not coalesce(public.can_edit_costs(v_t.org_id), false) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if v_t.status <> 'awarded' then
    raise exception 'Cette consultation n''est pas attribuée' using errcode = 'P0001';
  end if;
  select * into v_o from public.tender_offers where id = v_t.awarded_offer_id;

  if v_o.id is not null then
    -- Le coût budgété d'avant revient, là où il a été remplacé par le prix retenu et n'a pas été retouché depuis.
    update public.items i set cost_price = ti.budget_cost_before
      from public.tender_items ti join public.tender_offer_items oi on oi.tender_item_id = ti.id and oi.offer_id = v_o.id
     where ti.tender_id = v_t.id and i.id = ti.item_id and oi.unit_price is not null and not oi.not_quoted
       and i.cost_price is not distinct from oi.unit_price and i.cost_price is distinct from ti.budget_cost_before;
    -- Le bon de commande né de cette attribution est annulé (il reste lisible).
    update public.purchase_orders set status = 'cancelled' where tender_offer_id = v_o.id and status <> 'cancelled';
    -- Les documents demandés à ce sous-traitant et restés sans réponse ne sont plus exigés, s'il ne tient rien d'autre ici.
    delete from public.document_requirements r
     where r.project_id = v_t.project_id and r.partner_id = v_o.partner_id and r.status = 'requested' and r.partner_document_id is null
       and not exists (select 1 from public.tenders t join public.tender_offers o on o.id = t.awarded_offer_id
                        where t.project_id = v_t.project_id and t.status = 'awarded' and t.id <> v_t.id and o.partner_id = v_o.partner_id);
    update public.lots set awarded_partner_id = null where id = v_t.lot_id and awarded_partner_id = v_o.partner_id;
    perform public.bf_award_team_sync(v_t.id, v_o.partner_id, false);
  end if;
  update public.tender_items set budget_cost_before = null where tender_id = v_t.id;

  -- Les offres retrouvent leur état d'avant (une attribution antérieure à cette version n'en a pas gardé trace : on le déduit).
  update public.tender_offers set
         status = coalesce(status_before_award, case when is_late then 'late' else 'submitted' end),
         status_before_award = null, decided_at = null, decided_by = null
   where tender_id = v_t.id
     and (id = v_o.id or (status = 'rejected' and (status_before_award is not null or decided_at = v_t.awarded_at)));
  update public.tender_invitations i set
         status = coalesce(i.status_before_award,
                           case when exists (select 1 from public.tender_offers o where o.invitation_id = i.id and o.status in ('submitted', 'late', 'change_requested')) then 'submitted'
                                when i.viewed_at is not null then 'viewed'
                                else 'invited' end),
         status_before_award = null, awarded_notified_at = null, not_retained_notified_at = null
   where i.tender_id = v_t.id and i.status in ('awarded', 'not_retained');

  update public.tenders set status = 'sent', awarded_offer_id = null, awarded_at = null, awarded_by = null,
         reopened_at = now(), reopened_reason = left(trim(coalesce(p_reason, '')), 500)
   where id = v_t.id;
end $$;
comment on function public.tender_unaward(uuid, text) is 'Annule une attribution : consultation rouverte, offres et consultés rétablis, coût budgété d''avant, bon de commande annulé, équipe mise à jour.';
revoke all on function public.tender_unaward(uuid, text) from public, anon;
grant execute on function public.tender_unaward(uuid, text) to authenticated;

notify pgrst, 'reload schema';
