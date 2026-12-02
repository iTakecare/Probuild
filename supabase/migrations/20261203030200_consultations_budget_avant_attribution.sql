-- =============================================================================
-- Consultations : le coût budgété d'avant l'attribution reste lisible.
--   À l'attribution, le coût des postes du devis peut être aligné sur les prix retenus (budget du lot).
--   Sans trace, le comparatif afficherait ensuite « écart au budget : 0 % ». On garde donc, poste par poste,
--   le coût prévu au moment d'attribuer. Colonne interne : la fonction du lien personnel (token_consultations_get)
--   ne rend que code, intitulé, unité, quantité et description des postes.
-- Rejouable : colonne ajoutée si absente, fonction remplacée.
-- =============================================================================
alter table public.tender_items add column if not exists budget_cost_before numeric(14,4);
comment on column public.tender_items.budget_cost_before is 'Coût budgété du poste du devis au moment de l''attribution (interne, jamais transmis aux consultés).';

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

  update public.tasks set status = 'done', done_at = now() where ref_id = v_t.id and ref_type in ('tender', 'tender_question') and status = 'open';
  return v_po;
end $$;
comment on function public.tender_award(uuid, boolean, boolean, text[]) is 'Retient une offre : statuts, sous-traitant du lot, bon de commande en brouillon, documents exigés. Rien n''est envoyé au sous-traitant.';

notify pgrst, 'reload schema';
