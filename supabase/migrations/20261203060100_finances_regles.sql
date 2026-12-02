-- =============================================================================
-- BuildFlow v2 — FINANCES (§ 8) : règles de gestion
--   1. colonnes ajoutées (rien n'est renommé ni retiré)
--   2. totaux d'une facture calculés par la base à partir de ses lignes
--   3. numérotation continue des factures, par entreprise, par série et par année
--   4. garde-fous : une facture émise ne se modifie plus, ne se supprime plus, s'annule par une note de crédit
--   5. paiements : reste dû et statut tenus par la base
--   6. avenants : numéro, validation par le gestionnaire du chantier, accord du client en option (§ 8.2)
--   7. factures des sous-traitants : contrôle (bon de commande, avancement, autoliquidation, art. 30bis), validation
--   8. vues : project_financials complétée, project_lot_financials
-- Rejouable. Aucune donnée supprimée.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Colonnes ajoutées
-- -----------------------------------------------------------------------------
-- Ligne qui déduit un acompte déjà facturé : référence de la facture d'acompte.
alter table public.invoice_lines add column if not exists deducts_invoice_id uuid references public.invoices(id) on delete set null;
-- Relances d'une facture client
alter table public.invoices add column if not exists reminder_count integer not null default 0;
alter table public.invoices add column if not exists last_reminder_at timestamptz;
-- Note de crédit : facture qu'elle annule
alter table public.invoices add column if not exists credits_invoice_id uuid references public.invoices(id) on delete set null;
-- Facture d'un sous-traitant : lot concerné, payé à ce jour, retenue art. 30bis à opérer
alter table public.supplier_invoices add column if not exists lot_id uuid references public.lots(id) on delete set null;
alter table public.supplier_invoices add column if not exists paid_amount numeric(14,2) not null default 0;
alter table public.supplier_invoices add column if not exists withholding_30bis boolean not null default false;
alter table public.supplier_invoices add column if not exists checked_by uuid references auth.users(id) on delete set null;
alter table public.supplier_invoices add column if not exists checked_at timestamptz;
-- Avenant : qui l'a chiffré
alter table public.change_orders add column if not exists priced_by uuid references auth.users(id) on delete set null;
alter table public.change_orders add column if not exists priced_at timestamptz;

-- Drapeau de transaction posé par les fonctions de ce fichier : les triggers de garde laissent passer ce qu'elles écrivent.
create or replace function public.finances_guard_open()
returns boolean language sql stable set search_path = public as $$
  select coalesce(current_setting('buildflow.finances', true), '') = '1' or public.is_service_context();
$$;
comment on function public.finances_guard_open() is '[interne] Vrai pendant une fonction finances_* ou en contexte de service.';

-- -----------------------------------------------------------------------------
-- 2. Totaux d'une facture : somme des lignes par taux, arrondie au centime par taux (pratique belge)
-- -----------------------------------------------------------------------------
create or replace function public.finances_invoice_totals(p_invoice uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_rc boolean;
  v_excl numeric(14,2);
  v_vat numeric(14,2);
  v_prev text := coalesce(current_setting('buildflow.finances', true), '');
begin
  select reverse_charge into v_rc from public.invoices where id = p_invoice;
  if not found then return; end if;
  select coalesce(sum(g.base), 0), coalesce(sum(g.vat), 0) into v_excl, v_vat
  from (
    select sum(round(l.quantity * l.unit_price, 2)) as base,
           case when v_rc then 0 else round(sum(round(l.quantity * l.unit_price, 2)) * l.vat_rate / 100, 2) end as vat
    from public.invoice_lines l where l.invoice_id = p_invoice group by l.vat_rate
  ) g;
  perform set_config('buildflow.finances', '1', true);
  update public.invoices set total_excl = v_excl, total_vat = v_vat, total_incl = v_excl + v_vat
  where id = p_invoice and (total_excl, total_vat, total_incl) is distinct from (v_excl, v_vat, v_excl + v_vat);
  perform set_config('buildflow.finances', v_prev, true);
end $$;
comment on function public.finances_invoice_totals(uuid) is '[interne] Recalcule les totaux d''une facture d''après ses lignes.';

create or replace function public.finances_invoice_lines_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_status text;
  v_invoice uuid;
begin
  if tg_op = 'DELETE' then v_invoice := old.invoice_id; else v_invoice := new.invoice_id; end if;
  select status into v_status from public.invoices where id = v_invoice;
  -- Facture introuvable : suppression en cascade, on laisse faire.
  if found and v_status <> 'draft' and not public.finances_guard_open() then
    raise exception 'Les lignes d''une facture contrôlée ou émise ne se modifient plus' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.invoice_id is distinct from old.invoice_id then
    raise exception 'Une ligne ne change pas de facture' using errcode = '22023';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
comment on function public.finances_invoice_lines_guard() is '[interne] Trigger : lignes figées dès que la facture n''est plus un brouillon.';
drop trigger if exists invoice_lines_guard on public.invoice_lines;
create trigger invoice_lines_guard before insert or update or delete on public.invoice_lines for each row execute function public.finances_invoice_lines_guard();

create or replace function public.finances_invoice_lines_totals()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then perform public.finances_invoice_totals(old.invoice_id);
  else perform public.finances_invoice_totals(new.invoice_id); end if;
  return null;
end $$;
comment on function public.finances_invoice_lines_totals() is '[interne] Trigger : recalcul des totaux après une écriture de ligne.';
drop trigger if exists invoice_lines_totals on public.invoice_lines;
create trigger invoice_lines_totals after insert or update or delete on public.invoice_lines for each row execute function public.finances_invoice_lines_totals();

-- -----------------------------------------------------------------------------
-- 3. Numérotation : un compteur par entreprise, série (F factures, NC notes de crédit) et année.
--    Le numéro n'est attribué qu'à l'émission : pas de trou, pas de doublon (verrou de ligne sur le compteur).
-- -----------------------------------------------------------------------------
create table if not exists public.invoice_counters (
  org_id      uuid not null references public.organizations(id) on delete cascade,
  series      text not null,
  year        integer not null,
  last_number integer not null default 0,
  last_date   date,
  primary key (org_id, series, year)
);
alter table public.invoice_counters enable row level security;
-- Aucune policy : la table n'est lue et écrite que par finances_issue_invoice().
revoke all on public.invoice_counters from anon, authenticated;

-- Communication structurée belge : 10 chiffres + 2 de contrôle (modulo 97, 97 si le reste est nul).
create or replace function public.finances_structured_communication(p_year integer, p_series_digit integer, p_number integer)
returns text language sql immutable set search_path = public as $$
  with b as (select lpad((p_year % 100)::text, 2, '0') || p_series_digit::text || lpad(p_number::text, 7, '0') as base),
       c as (select base, lpad((case when base::bigint % 97 = 0 then 97 else base::bigint % 97 end)::text, 2, '0') as chk from b)
  select '+++' || substr(base || chk, 1, 3) || '/' || substr(base || chk, 4, 4) || '/' || substr(base || chk, 8, 5) || '+++' from c;
$$;

create or replace function public.finances_invoice_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_open boolean := public.finances_guard_open();
begin
  if tg_op = 'INSERT' then
    if not v_open then
      new.status := 'draft'; new.number := ''; new.issue_date := null; new.sent_at := null;
      new.controlled_by := null; new.controlled_at := null; new.paid_amount := 0;
      new.created_by := coalesce(new.created_by, auth.uid());
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    -- Cascade depuis l'entreprise ou le chantier : on laisse faire.
    if not exists (select 1 from public.projects p where p.id = old.project_id) then return old; end if;
    if old.status not in ('draft', 'controlled') and not v_open then
      raise exception 'Une facture émise ne se supprime pas : établissez une note de crédit' using errcode = '42501';
    end if;
    return old;
  end if;

  if v_open then return new; end if;

  if old.status in ('sent', 'partially_paid', 'paid', 'cancelled') then
    if (new.number, new.kind, new.issue_date, new.total_excl, new.total_vat, new.total_incl, new.reverse_charge, new.project_id, new.client_partner_id, new.structured_communication, new.legal_mentions, new.paid_amount, new.status)
       is distinct from (old.number, old.kind, old.issue_date, old.total_excl, old.total_vat, old.total_incl, old.reverse_charge, old.project_id, old.client_partner_id, old.structured_communication, old.legal_mentions, old.paid_amount, old.status) then
      raise exception 'Une facture émise ne se modifie plus : établissez une note de crédit' using errcode = '42501';
    end if;
    return new;
  end if;

  -- Brouillon ou contrôlée
  if new.status not in ('draft', 'controlled') then
    raise exception 'L''émission d''une facture passe par finances_issue_invoice()' using errcode = '42501';
  end if;
  if new.number is distinct from old.number or new.paid_amount is distinct from old.paid_amount then
    raise exception 'Le numéro et le montant payé d''une facture sont tenus par la base' using errcode = '42501';
  end if;
  if new.status = 'controlled' and old.status = 'draft' then
    -- § 8.3 : une facture n'est émise qu'après le contrôle de l'administrateur
    if not coalesce(public.is_org_admin(new.org_id), false) then
      raise exception 'Le contrôle d''une facture revient à un administrateur' using errcode = '42501';
    end if;
    new.controlled_by := auth.uid(); new.controlled_at := now();
  elsif new.status = 'draft' and old.status = 'controlled' then
    new.controlled_by := null; new.controlled_at := null;
  end if;
  return new;
end $$;
comment on function public.finances_invoice_guard() is '[interne] Trigger : cycle de vie d''une facture client.';
drop trigger if exists invoices_guard on public.invoices;
create trigger invoices_guard before insert or update or delete on public.invoices for each row execute function public.finances_invoice_guard();

-- L'autoliquidation change la TVA : les totaux suivent.
create or replace function public.finances_invoice_after_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.reverse_charge is distinct from old.reverse_charge then perform public.finances_invoice_totals(new.id); end if;
  return null;
end $$;
comment on function public.finances_invoice_after_update() is '[interne] Trigger : recalcul des totaux quand l''autoliquidation change.';
drop trigger if exists invoices_after_update on public.invoices;
create trigger invoices_after_update after update on public.invoices for each row execute function public.finances_invoice_after_update();

-- Émission : numéro, date, échéance, communication structurée, mentions légales du pays.
create or replace function public.finances_issue_invoice(p_invoice uuid, p_issue_date date default current_date)
returns public.invoices language plpgsql security definer set search_path = public as $$
declare
  v public.invoices;
  v_org public.organizations;
  v_series text;
  v_digit integer;
  v_year integer := extract(year from p_issue_date)::integer;
  v_n integer;
  v_last date;
  v_prefix text;
  v_terms integer;
  v_mentions text := '';
  v_m text;
begin
  select * into v from public.invoices where id = p_invoice for update;
  if not found then raise exception 'Facture introuvable' using errcode = 'P0002'; end if;
  if not coalesce(public.can_see_invoicing(v.org_id), false) then raise exception 'Accès refusé' using errcode = '42501'; end if;
  if v.status <> 'controlled' then raise exception 'Seule une facture contrôlée par un administrateur peut être émise' using errcode = '22023'; end if;
  if not exists (select 1 from public.invoice_lines l where l.invoice_id = v.id) then raise exception 'La facture n''a aucune ligne' using errcode = '22023'; end if;
  if p_issue_date is null or p_issue_date > current_date then raise exception 'Date de facture invalide' using errcode = '22023'; end if;
  if v.kind = 'credit_note' and v.total_excl > 0 then raise exception 'Une note de crédit porte un montant négatif' using errcode = '22023'; end if;
  if v.kind <> 'credit_note' and v.total_excl <= 0 then raise exception 'Le total de la facture doit être positif' using errcode = '22023'; end if;

  select * into v_org from public.organizations where id = v.org_id;
  v_series := case when v.kind = 'credit_note' then 'NC' else 'F' end;
  v_digit := case when v.kind = 'credit_note' then 9 else 1 end;
  v_prefix := coalesce(nullif(v_org.settings ->> (case when v.kind = 'credit_note' then 'credit_note_prefix' else 'invoice_prefix' end), ''), v_series);

  insert into public.invoice_counters (org_id, series, year) values (v.org_id, v_series, v_year) on conflict do nothing;
  select last_number, last_date into v_n, v_last from public.invoice_counters where org_id = v.org_id and series = v_series and year = v_year for update;
  -- Chronologie : une facture ne peut pas être datée avant la précédente de la même série.
  if v_last is not null and p_issue_date < v_last then
    raise exception 'La date ne peut pas précéder celle de la facture précédente (%)', to_char(v_last, 'DD/MM/YYYY') using errcode = '22023';
  end if;
  v_n := v_n + 1;
  update public.invoice_counters set last_number = v_n, last_date = p_issue_date where org_id = v.org_id and series = v_series and year = v_year;

  v_terms := coalesce((public.country_setting(v_org.country, 'payment_terms_days', p_issue_date) #>> '{}')::integer, 30);
  if v.reverse_charge then
    v_m := public.country_setting(v_org.country, 'reverse_charge', p_issue_date) ->> 'mention';
    if coalesce(v_m, '') <> '' then v_mentions := v_m; end if;
  elsif exists (select 1 from public.invoice_lines l where l.invoice_id = v.id and l.vat_rate = 6) then
    v_m := public.country_setting(v_org.country, 'reduced_vat_attestation', p_issue_date) ->> 'mention';
    if coalesce(v_m, '') <> '' then v_mentions := v_m; end if;
  end if;
  if coalesce(v.legal_mentions, '') <> '' and position(v.legal_mentions in v_mentions) = 0 then
    v_mentions := trim(both E'\n' from v_mentions || E'\n' || v.legal_mentions);
  end if;

  perform set_config('buildflow.finances', '1', true);
  update public.invoices
  set number = v_prefix || '-' || v_year || '-' || lpad(v_n::text, 4, '0'),
      status = 'sent', issue_date = p_issue_date, sent_at = now(),
      due_date = coalesce(v.due_date, p_issue_date + v_terms),
      structured_communication = public.finances_structured_communication(v_year, v_digit, v_n),
      legal_mentions = v_mentions
  where id = v.id
  returning * into v;
  perform public.audit(v.org_id, v.project_id, 'invoice_issued', 'invoices', v.id, null, jsonb_build_object('number', v.number, 'total_incl', v.total_incl));
  return v;
end $$;
comment on function public.finances_issue_invoice(uuid, date) is 'Émet une facture contrôlée : numéro continu par entreprise, série et année, échéance, communication structurée, mentions légales. Réservée à qui voit la facturation.';

-- Annulation d'une facture émise : note de crédit du même montant, numérotée dans sa propre série.
create or replace function public.finances_credit_invoice(p_invoice uuid, p_reason text default '')
returns public.invoices language plpgsql security definer set search_path = public as $$
declare
  v public.invoices;
  n public.invoices;
begin
  select * into v from public.invoices where id = p_invoice for update;
  if not found then raise exception 'Facture introuvable' using errcode = 'P0002'; end if;
  if not coalesce(public.can_see_invoicing(v.org_id), false) then raise exception 'Accès refusé' using errcode = '42501'; end if;
  if v.kind = 'credit_note' or v.status not in ('sent', 'partially_paid', 'paid') then raise exception 'Seule une facture émise s''annule par une note de crédit' using errcode = '22023'; end if;
  if v.paid_amount <> 0 then raise exception 'Un paiement est enregistré sur cette facture : retirez-le d''abord' using errcode = '22023'; end if;
  perform set_config('buildflow.finances', '1', true);
  insert into public.invoices (org_id, project_id, client_partner_id, kind, status, statement_id, reverse_charge, credits_invoice_id, notes, controlled_by, controlled_at, created_by)
  values (v.org_id, v.project_id, v.client_partner_id, 'credit_note', 'controlled', null, v.reverse_charge, v.id,
          trim('Note de crédit sur la facture ' || v.number || case when coalesce(p_reason, '') <> '' then ' : ' || p_reason else '' end), auth.uid(), now(), auth.uid())
  returning * into n;
  insert into public.invoice_lines (org_id, project_id, invoice_id, item_id, lot_id, change_order_id, label, unit, quantity, unit_price, progress_pct, vat_rate, position, deducts_invoice_id)
  select l.org_id, l.project_id, n.id, l.item_id, l.lot_id, l.change_order_id, l.label, l.unit, -l.quantity, l.unit_price, null, l.vat_rate, l.position, null
  from public.invoice_lines l where l.invoice_id = v.id;
  n := public.finances_issue_invoice(n.id, current_date);
  -- La facture et sa note de crédit s'annulent : aucune des deux ne compte plus dans le facturé ni dans le reste dû.
  perform set_config('buildflow.finances', '1', true);
  update public.invoices set status = 'cancelled' where id in (v.id, n.id);
  select * into n from public.invoices where id = n.id;
  perform public.audit(v.org_id, v.project_id, 'invoice_credited', 'invoices', v.id, jsonb_build_object('number', v.number), jsonb_build_object('credit_note', n.number, 'reason', p_reason));
  return n;
end $$;
comment on function public.finances_credit_invoice(uuid, text) is 'Annule une facture émise et non payée par une note de crédit du même montant (série NC). Réservée à qui voit la facturation.';

-- Relance : compte et date, le texte est préparé à l'écran (aucun e-mail n'est envoyé).
create or replace function public.finances_log_reminder(p_invoice uuid)
returns public.invoices language plpgsql security definer set search_path = public as $$
declare v public.invoices;
begin
  select * into v from public.invoices where id = p_invoice for update;
  if not found then raise exception 'Facture introuvable' using errcode = 'P0002'; end if;
  if not coalesce(public.can_see_invoicing(v.org_id), false) then raise exception 'Accès refusé' using errcode = '42501'; end if;
  if v.status not in ('sent', 'partially_paid') then raise exception 'Seule une facture émise et non soldée se relance' using errcode = '22023'; end if;
  perform set_config('buildflow.finances', '1', true);
  update public.invoices set reminder_count = reminder_count + 1, last_reminder_at = now() where id = v.id returning * into v;
  perform public.audit(v.org_id, v.project_id, 'invoice_reminder', 'invoices', v.id, null, jsonb_build_object('reminder', v.reminder_count));
  return v;
end $$;
comment on function public.finances_log_reminder(uuid) is 'Note une relance sur une facture émise non soldée.';

-- -----------------------------------------------------------------------------
-- 5. Paiements : reste dû et statut
-- -----------------------------------------------------------------------------
create or replace function public.finances_payment_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_status text;
begin
  if tg_op = 'DELETE' then return old; end if;
  if new.amount = 0 then raise exception 'Montant du paiement manquant' using errcode = '22023'; end if;
  if (new.invoice_id is null) = (new.supplier_invoice_id is null) then
    raise exception 'Un paiement se rattache à une facture client ou à une facture reçue' using errcode = '22023';
  end if;
  if new.invoice_id is not null then
    new.direction := 'in';
    select status into v_status from public.invoices where id = new.invoice_id;
    if v_status not in ('sent', 'partially_paid', 'paid') then raise exception 'Un paiement ne s''enregistre que sur une facture émise' using errcode = '22023'; end if;
  else
    new.direction := 'out';
    select status into v_status from public.supplier_invoices where id = new.supplier_invoice_id;
    -- § 8.5 : le gestionnaire valide la facture avant tout paiement (contrôle art. 30bis compris)
    if v_status not in ('approved', 'paid') then raise exception 'La facture doit être validée pour paiement avant d''être payée' using errcode = '22023'; end if;
  end if;
  new.validated_by := coalesce(new.validated_by, auth.uid());
  return new;
end $$;
comment on function public.finances_payment_guard() is '[interne] Trigger : un paiement suit une facture émise ou validée.';
drop trigger if exists payments_guard on public.payments;
create trigger payments_guard before insert or update on public.payments for each row execute function public.finances_payment_guard();

create or replace function public.finances_payment_apply()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_ids uuid[] := '{}';
  v_sids uuid[] := '{}';
  v_id uuid;
  v_paid numeric(14,2);
  v_prev text := coalesce(current_setting('buildflow.finances', true), '');
begin
  if tg_op <> 'INSERT' then v_ids := v_ids || old.invoice_id; v_sids := v_sids || old.supplier_invoice_id; end if;
  if tg_op <> 'DELETE' then v_ids := v_ids || new.invoice_id; v_sids := v_sids || new.supplier_invoice_id; end if;
  perform set_config('buildflow.finances', '1', true);
  foreach v_id in array array_remove(v_ids, null) loop
    select coalesce(sum(amount), 0) into v_paid from public.payments where invoice_id = v_id;
    update public.invoices i
    set paid_amount = v_paid,
        status = case when i.status not in ('sent', 'partially_paid', 'paid') then i.status
                      when v_paid >= i.total_incl - 0.004 and i.total_incl > 0 then 'paid'
                      when v_paid > 0 then 'partially_paid' else 'sent' end
    where i.id = v_id;
  end loop;
  foreach v_id in array array_remove(v_sids, null) loop
    select coalesce(sum(amount), 0) into v_paid from public.payments where supplier_invoice_id = v_id;
    update public.supplier_invoices s
    set paid_amount = v_paid,
        status = case when s.status not in ('approved', 'paid') then s.status
                      when v_paid >= s.total_incl - 0.004 and s.total_incl > 0 then 'paid' else 'approved' end,
        paid_at = case when v_paid >= s.total_incl - 0.004 and s.total_incl > 0 then coalesce(s.paid_at, now()) else null end
    where s.id = v_id;
  end loop;
  perform set_config('buildflow.finances', v_prev, true);
  return null;
end $$;
comment on function public.finances_payment_apply() is '[interne] Trigger : montant payé et statut des factures après un paiement.';
drop trigger if exists payments_apply on public.payments;
create trigger payments_apply after insert or update or delete on public.payments for each row execute function public.finances_payment_apply();

-- -----------------------------------------------------------------------------
-- 6. Avenants (§ 8.2)
-- -----------------------------------------------------------------------------
-- Qui valide : le gestionnaire désigné du chantier ; à défaut de gestionnaire, ou en secours, un administrateur.
create or replace function public.finances_can_validate(p_project uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select p.manager_user_id = auth.uid() or public.is_org_admin(p.org_id) from public.projects p where p.id = p_project), false);
$$;
comment on function public.finances_can_validate(uuid) is 'Vrai pour le gestionnaire désigné du chantier et pour un administrateur de l''entreprise.';

create or replace function public.finances_change_order_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_open boolean := public.finances_guard_open();
  v_n integer;
begin
  if tg_op = 'INSERT' then
    if coalesce(new.number, '') = '' then
      select coalesce(max(nullif(regexp_replace(c.number, '\D', '', 'g'), '')::integer), 0) + 1 into v_n from public.change_orders c where c.project_id = new.project_id and c.number ~ '^AV-[0-9]+$';
      new.number := 'AV-' || lpad(v_n::text, 2, '0');
    end if;
    if not v_open then
      new.status := case when new.status in ('requested', 'priced') then new.status else 'requested' end;
      new.validated_by := null; new.validated_at := null; new.purchase_order_id := null; new.validation_request_id := null;
      new.requested_by := coalesce(new.requested_by, auth.uid());
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if not exists (select 1 from public.projects p where p.id = old.project_id) then return old; end if;
    if old.status not in ('requested', 'priced', 'cancelled', 'refused') and not v_open then
      raise exception 'Un avenant validé ou soumis à accord ne se supprime pas' using errcode = '42501';
    end if;
    return old;
  end if;
  if v_open then return new; end if;
  -- § 8.2 : bloqué pendant la demande d'accord ; figé une fois validé.
  if old.status in ('awaiting_approval', 'validated', 'executed') then
    if (new.status, new.sale_amount, new.cost_amount, new.delay_days, new.partner_id, new.lot_id, new.vat_rate, new.needs_external_approval)
       is distinct from (old.status, old.sale_amount, old.cost_amount, old.delay_days, old.partner_id, old.lot_id, old.vat_rate, old.needs_external_approval) then
      raise exception 'Cet avenant est % : il ne se modifie plus', case old.status when 'awaiting_approval' then 'en attente d''accord' else 'validé' end using errcode = '42501';
    end if;
    return new;
  end if;
  if new.status is distinct from old.status and (new.status not in ('requested', 'priced', 'cancelled') or old.status in ('refused', 'cancelled')) then
    raise exception 'La validation d''un avenant revient au gestionnaire du chantier (finances_decide_change_order)' using errcode = '42501';
  end if;
  if new.status = 'priced' and old.status <> 'priced' then new.priced_by := auth.uid(); new.priced_at := now(); end if;
  return new;
end $$;
comment on function public.finances_change_order_guard() is '[interne] Trigger : cycle de vie d''un avenant.';
drop trigger if exists change_orders_guard on public.change_orders;
create trigger change_orders_guard before insert or update or delete on public.change_orders for each row execute function public.finances_change_order_guard();

-- Demande d'accord au client, à l'architecte ou aux deux (circuit § 2.6) : l'avenant est bloqué jusqu'à leur réponse.
create or replace function public.finances_submit_change_order(p_change_order uuid, p_roles public.project_role[] default array['client']::public.project_role[])
returns public.change_orders language plpgsql security definer set search_path = public as $$
declare
  c public.change_orders;
  v_req uuid;
  v_days integer;
begin
  select * into c from public.change_orders where id = p_change_order for update;
  if not found then raise exception 'Avenant introuvable' using errcode = 'P0002'; end if;
  if not coalesce(public.finances_can_validate(c.project_id), false) then raise exception 'Seul le gestionnaire du chantier demande l''accord du client' using errcode = '42501'; end if;
  if c.status <> 'priced' then raise exception 'L''avenant doit d''abord être chiffré' using errcode = '22023'; end if;
  if p_roles is null or array_length(p_roles, 1) is null or not (p_roles <@ array['client', 'architect', 'project_manager']::public.project_role[]) then
    raise exception 'L''accord se demande au client, à l''architecte ou au maître d''œuvre' using errcode = '22023';
  end if;
  select validation_delay_days into v_days from public.projects where id = c.project_id;
  insert into public.validation_requests (org_id, project_id, kind, title, description, options, target_type, target_id, required_roles, due_date, status, created_by)
  values (c.org_id, c.project_id, 'change_order', 'Avenant ' || c.number || ' : ' || c.title, c.description,
          jsonb_build_array(jsonb_build_object('key', 'accept', 'label', 'Accord', 'price_delta', c.sale_amount, 'delay_days', c.delay_days)),
          'change_order', c.id, p_roles, current_date + coalesce(v_days, 5), 'pending', auth.uid())
  returning id into v_req;
  perform set_config('buildflow.finances', '1', true);
  update public.change_orders set status = 'awaiting_approval', needs_external_approval = true, validation_request_id = v_req where id = c.id returning * into c;
  return c;
end $$;
comment on function public.finances_submit_change_order(uuid, public.project_role[]) is 'Envoie un avenant chiffré à l''accord du client ou de l''architecte : il reste bloqué jusqu''à leur réponse. Réservée au gestionnaire du chantier.';

-- Décision du gestionnaire : validate, refuse, execute, cancel, reopen.
create or replace function public.finances_decide_change_order(p_change_order uuid, p_decision text, p_reason text default '')
returns public.change_orders language plpgsql security definer set search_path = public as $$
declare
  c public.change_orders;
  v_req_status text;
  v_po uuid;
begin
  select * into c from public.change_orders where id = p_change_order for update;
  if not found then raise exception 'Avenant introuvable' using errcode = 'P0002'; end if;
  if not coalesce(public.finances_can_validate(c.project_id), false) then raise exception 'La décision revient au gestionnaire du chantier' using errcode = '42501'; end if;
  if c.validation_request_id is not null then
    select status into v_req_status from public.validation_requests where id = c.validation_request_id;
  end if;
  perform set_config('buildflow.finances', '1', true);

  if p_decision = 'validate' then
    if c.status = 'awaiting_approval' then
      if coalesce(v_req_status, 'pending') not in ('approved', 'applied') then
        raise exception 'L''accord demandé n''est pas encore donné : l''avenant reste bloqué' using errcode = '22023';
      end if;
    elsif c.status <> 'priced' then
      raise exception 'Seul un avenant chiffré se valide' using errcode = '22023';
    end if;
    -- § 8.2.5 : bon de commande complémentaire pour le sous-traitant concerné
    if c.partner_id is not null and c.cost_amount <> 0 and c.purchase_order_id is null then
      insert into public.purchase_orders (org_id, project_id, lot_id, partner_id, change_order_id, kind, number, title, amount, status, created_by)
      values (c.org_id, c.project_id, c.lot_id, c.partner_id, c.id, 'complementary', 'BC-' || c.number, 'Avenant ' || c.number || ' : ' || c.title, c.cost_amount, 'draft', auth.uid())
      returning id into v_po;
    end if;
    -- Le délai accordé repousse la date de fin convenue.
    if c.delay_days <> 0 then
      update public.projects set contractual_end_date = contractual_end_date + c.delay_days where id = c.project_id and contractual_end_date is not null;
    end if;
    update public.change_orders set status = 'validated', validated_by = auth.uid(), validated_at = now(), purchase_order_id = coalesce(v_po, purchase_order_id), refused_reason = ''
    where id = c.id returning * into c;
    if c.validation_request_id is not null then update public.validation_requests set status = 'applied' where id = c.validation_request_id and status = 'approved'; end if;

  elsif p_decision = 'refuse' then
    if c.status not in ('requested', 'priced', 'awaiting_approval') then raise exception 'Cet avenant ne peut plus être refusé' using errcode = '22023'; end if;
    update public.change_orders set status = 'refused', refused_reason = coalesce(p_reason, ''), validated_by = auth.uid(), validated_at = now() where id = c.id returning * into c;
    if c.validation_request_id is not null then update public.validation_requests set status = 'cancelled' where id = c.validation_request_id and status = 'pending'; end if;

  elsif p_decision = 'execute' then
    if c.status <> 'validated' then raise exception 'Un avenant ne s''exécute qu''après sa validation' using errcode = '22023'; end if;
    update public.change_orders set status = 'executed' where id = c.id returning * into c;

  elsif p_decision = 'cancel' then
    if c.status in ('validated', 'executed') then
      if exists (select 1 from public.invoice_lines l join public.invoices i on i.id = l.invoice_id where l.change_order_id = c.id and i.status <> 'cancelled') then
        raise exception 'Cet avenant est déjà facturé : il ne s''annule plus' using errcode = '22023';
      end if;
      if c.delay_days <> 0 then
        update public.projects set contractual_end_date = contractual_end_date - c.delay_days where id = c.project_id and contractual_end_date is not null;
      end if;
      update public.purchase_orders set status = 'cancelled' where id = c.purchase_order_id and status = 'draft';
    end if;
    update public.change_orders set status = 'cancelled', refused_reason = coalesce(p_reason, '') where id = c.id returning * into c;
    if c.validation_request_id is not null then update public.validation_requests set status = 'cancelled' where id = c.validation_request_id and status = 'pending'; end if;

  elsif p_decision = 'withdraw' then
    -- Retire la demande d'accord : l'avenant redevient modifiable.
    if c.status <> 'awaiting_approval' then raise exception 'Aucune demande d''accord en cours' using errcode = '22023'; end if;
    update public.validation_requests set status = 'cancelled' where id = c.validation_request_id and status = 'pending';
    update public.change_orders set status = 'priced', needs_external_approval = false where id = c.id returning * into c;

  else
    raise exception 'Décision inconnue : %', p_decision using errcode = '22023';
  end if;
  return c;
end $$;
comment on function public.finances_decide_change_order(uuid, text, text) is 'Décision du gestionnaire du chantier sur un avenant : validate (crée le bon de commande complémentaire, repousse la fin convenue), refuse, execute, cancel, withdraw.';

-- -----------------------------------------------------------------------------
-- 7. Factures des sous-traitants et fournisseurs (§ 8.4, 8.5)
-- -----------------------------------------------------------------------------
create or replace function public.finances_supplier_invoice_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if not exists (select 1 from public.organizations o where o.id = old.org_id) then return old; end if;
    if old.status in ('approved', 'paid') and not public.finances_guard_open() then
      raise exception 'Une facture validée pour paiement ne se supprime pas' using errcode = '42501';
    end if;
    return old;
  end if;
  if public.finances_guard_open() then return new; end if;
  if tg_op = 'INSERT' then
    new.status := case when new.project_id is null then 'to_attribute' else 'received' end;
    new.approved_by := null; new.approved_at := null; new.paid_at := null; new.paid_amount := 0;
    new.compliance_checked_at := null; new.compliance_ok := null; new.discrepancies := '[]'::jsonb; new.withholding_30bis := false;
    return new;
  end if;
  if new.status in ('checked', 'approved', 'paid') and new.status is distinct from old.status then
    raise exception 'Le contrôle et la validation d''une facture reçue passent par finances_check_supplier_invoice() et finances_approve_supplier_invoice()' using errcode = '42501';
  end if;
  if old.status in ('approved', 'paid') and
     (new.total_excl, new.total_vat, new.total_incl, new.partner_id, new.project_id, new.purchase_order_id, new.reverse_charge, new.paid_amount, new.status)
     is distinct from (old.total_excl, old.total_vat, old.total_incl, old.partner_id, old.project_id, old.purchase_order_id, old.reverse_charge, old.paid_amount, old.status) then
    raise exception 'Une facture validée pour paiement ne se modifie plus' using errcode = '42501';
  end if;
  -- Un montant, un tiers ou un chantier modifié : le contrôle est à refaire.
  if old.status = 'checked' and
     (new.total_excl, new.total_vat, new.total_incl, new.partner_id, new.project_id, new.purchase_order_id, new.reverse_charge, new.kind)
     is distinct from (old.total_excl, old.total_vat, old.total_incl, old.partner_id, old.project_id, old.purchase_order_id, old.reverse_charge, old.kind) then
    new.status := case when new.project_id is null then 'to_attribute' else 'received' end;
    new.discrepancies := '[]'::jsonb; new.compliance_checked_at := null; new.compliance_ok := null; new.withholding_30bis := false;
  end if;
  if new.status in ('received', 'to_attribute') then
    new.status := case when new.project_id is null then 'to_attribute' else 'received' end;
  end if;
  return new;
end $$;
comment on function public.finances_supplier_invoice_guard() is '[interne] Trigger : cycle de vie d''une facture reçue.';
drop trigger if exists supplier_invoices_guard on public.supplier_invoices;
create trigger supplier_invoices_guard before insert or update or delete on public.supplier_invoices for each row execute function public.finances_supplier_invoice_guard();

-- Contrôle : bon de commande et avenants, avancement validé, autoliquidation, article 30bis.
create or replace function public.finances_check_supplier_invoice(p_invoice uuid)
returns public.supplier_invoices language plpgsql security definer set search_path = public as $$
declare
  s public.supplier_invoices;
  v_org public.organizations;
  v_partner public.partners;
  v_po public.purchase_orders;
  v_d jsonb := '[]'::jsonb;
  v_ordered numeric;
  v_billed numeric;
  v_progress numeric;
  v_has_items boolean;
  v_rc_enabled boolean;
  v_ok boolean;
  v_missing text[];
begin
  select * into s from public.supplier_invoices where id = p_invoice for update;
  if not found then raise exception 'Facture introuvable' using errcode = 'P0002'; end if;
  if not coalesce(public.can_see_costs(s.org_id), false) then raise exception 'Accès refusé' using errcode = '42501'; end if;
  if s.status in ('approved', 'paid', 'cancelled') then raise exception 'Cette facture est déjà validée ou annulée' using errcode = '22023'; end if;
  select * into v_org from public.organizations where id = s.org_id;
  select * into v_partner from public.partners where id = s.partner_id;

  if s.project_id is null then v_d := v_d || jsonb_build_object('kind', 'no_project'); end if;
  if s.partner_id is null then v_d := v_d || jsonb_build_object('kind', 'no_partner'); end if;
  if abs(s.total_incl - (s.total_excl + s.total_vat)) > 0.01 then
    v_d := v_d || jsonb_build_object('kind', 'totals', 'expected', s.total_excl + s.total_vat, 'actual', s.total_incl);
  end if;
  if s.number <> '' and exists (select 1 from public.supplier_invoices o where o.org_id = s.org_id and o.partner_id = s.partner_id and o.number = s.number and o.id <> s.id and o.status <> 'cancelled') then
    v_d := v_d || jsonb_build_object('kind', 'duplicate');
  end if;

  if s.purchase_order_id is not null then
    select * into v_po from public.purchase_orders where id = s.purchase_order_id;
    if v_po.partner_id is distinct from s.partner_id then v_d := v_d || jsonb_build_object('kind', 'partner_mismatch'); end if;
    if v_po.project_id is distinct from s.project_id then v_d := v_d || jsonb_build_object('kind', 'project_mismatch'); end if;
    if v_po.status = 'cancelled' then v_d := v_d || jsonb_build_object('kind', 'order_cancelled'); end if;
    -- Commandé : le bon de commande et les bons complémentaires des avenants validés du même sous-traitant sur le même lot
    select coalesce(sum(o.amount), 0) into v_ordered from public.purchase_orders o
    where o.status <> 'cancelled' and (o.id = v_po.id or (o.kind = 'complementary' and o.project_id = v_po.project_id and o.partner_id = v_po.partner_id and o.lot_id is not distinct from v_po.lot_id));
    select coalesce(sum(o.total_excl), 0) into v_billed from public.supplier_invoices o
    where o.status not in ('cancelled', 'disputed') and (o.id = s.id or o.purchase_order_id in (
      select o2.id from public.purchase_orders o2 where o2.id = v_po.id or (o2.kind = 'complementary' and o2.project_id = v_po.project_id and o2.partner_id = v_po.partner_id and o2.lot_id is not distinct from v_po.lot_id)));
    if v_billed > v_ordered + 0.01 then
      v_d := v_d || jsonb_build_object('kind', 'over_order', 'expected', round(v_ordered, 2), 'actual', round(v_billed, 2));
    end if;
    -- Avancement validé des postes commandés (§ 7.2)
    select count(*) > 0, coalesce(sum(round(poi.quantity * poi.unit_price, 2) * coalesce(i.progress_pct, 0) / 100), 0) into v_has_items, v_progress
    from public.purchase_order_items poi left join public.items i on i.id = poi.item_id
    where poi.purchase_order_id = v_po.id and poi.item_id is not null;
    if v_has_items and v_billed > v_progress + 0.01 then
      v_d := v_d || jsonb_build_object('kind', 'over_progress', 'expected', round(v_progress, 2), 'actual', round(v_billed, 2));
    end if;
  elsif s.kind = 'subcontractor' then
    v_d := v_d || jsonb_build_object('kind', 'no_order');
  end if;

  -- Autoliquidation : travaux immobiliers entre assujettis (paramètre du pays)
  v_rc_enabled := coalesce((public.country_setting(v_org.country, 'reverse_charge', coalesce(s.invoice_date, current_date)) ->> 'enabled')::boolean, false);
  if s.kind = 'subcontractor' and v_rc_enabled and coalesce(v_org.vat, '') <> '' and coalesce(v_partner.vat, '') <> '' and coalesce(v_partner.country, v_org.country) = v_org.country then
    if s.total_vat <> 0 or not s.reverse_charge then
      v_d := v_d || jsonb_build_object('kind', 'reverse_charge_expected', 'expected', 0, 'actual', s.total_vat);
    end if;
  elsif s.reverse_charge and s.total_vat <> 0 then
    v_d := v_d || jsonb_build_object('kind', 'reverse_charge_vat', 'expected', 0, 'actual', s.total_vat);
  end if;

  -- Article 30bis : attestations ONSS et fiscale validées et non échues (sous-traitants seulement)
  if s.kind = 'subcontractor' and s.partner_id is not null then
    select array_agg(k) into v_missing from unnest(array['onss_30bis', 'fiscal_30bis']) k
    where not exists (select 1 from public.partner_documents d where d.partner_id = s.partner_id and d.kind = k and d.status = 'validated' and (d.expires_at is null or d.expires_at >= current_date));
    v_ok := v_missing is null;
    if not v_ok then v_d := v_d || jsonb_build_object('kind', 'art30bis', 'note', array_to_string(v_missing, ', ')); end if;
  else
    v_ok := null;
  end if;

  perform set_config('buildflow.finances', '1', true);
  update public.supplier_invoices
  set discrepancies = v_d, compliance_checked_at = now(), compliance_ok = v_ok, withholding_30bis = coalesce(not v_ok, false),
      checked_by = auth.uid(), checked_at = now(),
      status = case when s.project_id is null then 'to_attribute' when s.status = 'disputed' then 'disputed' else 'checked' end
  where id = s.id returning * into s;
  return s;
end $$;
comment on function public.finances_check_supplier_invoice(uuid) is 'Contrôle une facture reçue : bon de commande et avenants, avancement validé, autoliquidation, article 30bis. Rend la facture avec ses écarts.';

-- Validation pour paiement par le gestionnaire (§ 8.5.4) : le contrôle art. 30bis est refait à cet instant.
create or replace function public.finances_approve_supplier_invoice(p_invoice uuid, p_decision text default 'approve')
returns public.supplier_invoices language plpgsql security definer set search_path = public as $$
declare
  s public.supplier_invoices;
begin
  select * into s from public.supplier_invoices where id = p_invoice for update;
  if not found then raise exception 'Facture introuvable' using errcode = 'P0002'; end if;
  if s.project_id is null then raise exception 'La facture doit d''abord être attribuée à un chantier' using errcode = '22023'; end if;
  if not (coalesce(public.finances_can_validate(s.project_id), false) or coalesce(public.can_edit_costs(s.org_id), false)) then
    raise exception 'La validation pour paiement revient au gestionnaire du chantier' using errcode = '42501';
  end if;
  if p_decision = 'approve' then
    if s.status not in ('received', 'checked', 'disputed') then raise exception 'Cette facture ne peut pas être validée dans son état actuel' using errcode = '22023'; end if;
    s := public.finances_check_supplier_invoice(p_invoice);
    perform set_config('buildflow.finances', '1', true);
    update public.supplier_invoices set status = 'approved', approved_by = auth.uid(), approved_at = now() where id = s.id returning * into s;
  elsif p_decision = 'dispute' then
    if s.status in ('paid', 'cancelled') then raise exception 'Cette facture est déjà payée ou annulée' using errcode = '22023'; end if;
    if s.paid_amount <> 0 then raise exception 'Un paiement est déjà enregistré sur cette facture' using errcode = '22023'; end if;
    perform set_config('buildflow.finances', '1', true);
    update public.supplier_invoices set status = 'disputed', approved_by = null, approved_at = null where id = s.id returning * into s;
  elsif p_decision = 'cancel' then
    if s.paid_amount <> 0 then raise exception 'Un paiement est déjà enregistré sur cette facture' using errcode = '22023'; end if;
    perform set_config('buildflow.finances', '1', true);
    update public.supplier_invoices set status = 'cancelled', approved_by = null, approved_at = null where id = s.id returning * into s;
  else
    raise exception 'Décision inconnue : %', p_decision using errcode = '22023';
  end if;
  return s;
end $$;
comment on function public.finances_approve_supplier_invoice(uuid, text) is 'Valide une facture reçue pour paiement (approve), la conteste (dispute) ou l''annule (cancel). Réservée au gestionnaire du chantier, au conducteur de travaux et à l''administrateur.';

-- -----------------------------------------------------------------------------
-- 8. Vues
-- -----------------------------------------------------------------------------
-- Vue financière du chantier : colonnes ajoutées en fin de liste (les premières ne changent pas).
create or replace view public.project_financials with (security_invoker = true) as
select p.id as project_id, p.org_id,
       pt.sale_total as quote_total,
       coalesce((select sum(co.sale_amount) from public.change_orders co where co.project_id = p.id and co.status in ('validated', 'executed')), 0)::numeric(14,2) as change_orders_sale,
       pt.cost_total as budget_cost,
       coalesce((select sum(co.cost_amount) from public.change_orders co where co.project_id = p.id and co.status in ('validated', 'executed')), 0)::numeric(14,2) as change_orders_cost,
       coalesce((select sum(po.amount) from public.purchase_orders po where po.project_id = p.id and po.kind <> 'materials' and po.status in ('sent', 'accepted')), 0)::numeric(14,2) as committed_subcontractors,
       coalesce((select sum(mo.quantity * (1 + mo.waste_pct / 100) * mo.unit_price) from public.material_orders mo where mo.project_id = p.id and mo.status in ('ordered', 'delivered', 'invoiced')), 0)::numeric(14,2) as committed_materials,
       coalesce((select sum(extract(epoch from (coalesce(a.check_out, a.check_in) - a.check_in)) / 3600 * coalesce(a.hourly_cost, 0)) from public.attendance a where a.project_id = p.id and a.partner_id is null), 0)::numeric(14,2) as committed_labor,
       coalesce((select sum(si.total_excl) from public.supplier_invoices si where si.project_id = p.id and si.status not in ('cancelled', 'disputed')), 0)::numeric(14,2) as supplier_invoiced,
       coalesce((select sum(i.total_excl) from public.invoices i where i.project_id = p.id and i.status in ('sent', 'partially_paid', 'paid')), 0)::numeric(14,2) as invoiced_excl,
       coalesce((select sum(i.paid_amount) from public.invoices i where i.project_id = p.id and i.status in ('sent', 'partially_paid', 'paid')), 0)::numeric(14,2) as collected_incl,
       -- Ajouts
       coalesce((select sum(i.total_incl) from public.invoices i where i.project_id = p.id and i.status in ('sent', 'partially_paid', 'paid')), 0)::numeric(14,2) as invoiced_incl,
       coalesce((select sum(i.total_incl - i.paid_amount) from public.invoices i where i.project_id = p.id and i.status in ('sent', 'partially_paid') and i.due_date < current_date), 0)::numeric(14,2) as overdue_incl,
       coalesce((select sum(si.paid_amount) from public.supplier_invoices si where si.project_id = p.id and si.status not in ('cancelled', 'disputed')), 0)::numeric(14,2) as supplier_paid_incl,
       coalesce((select sum(si.total_incl - si.paid_amount) from public.supplier_invoices si where si.project_id = p.id and si.status in ('received', 'checked', 'approved')), 0)::numeric(14,2) as supplier_due_incl,
       coalesce((select sum(co.sale_amount) from public.change_orders co where co.project_id = p.id and co.status in ('requested', 'priced', 'awaiting_approval')), 0)::numeric(14,2) as change_orders_pending_sale,
       coalesce((select sum(co.delay_days) from public.change_orders co where co.project_id = p.id and co.status in ('validated', 'executed')), 0)::integer as change_orders_delay_days,
       -- Coût réel : pour chaque nature de coût, le plus élevé de l'engagé et du facturé (une facture sans bon de commande compte aussi)
       (greatest(coalesce((select sum(po.amount) from public.purchase_orders po where po.project_id = p.id and po.kind <> 'materials' and po.status in ('sent', 'accepted')), 0),
                 coalesce((select sum(si.total_excl) from public.supplier_invoices si where si.project_id = p.id and si.kind = 'subcontractor' and si.status not in ('cancelled', 'disputed')), 0))
        + greatest(coalesce((select sum(mo.quantity * (1 + mo.waste_pct / 100) * mo.unit_price) from public.material_orders mo where mo.project_id = p.id and mo.status in ('ordered', 'delivered', 'invoiced')), 0),
                   coalesce((select sum(si.total_excl) from public.supplier_invoices si where si.project_id = p.id and si.kind <> 'subcontractor' and si.status not in ('cancelled', 'disputed')), 0))
        + coalesce((select sum(extract(epoch from (coalesce(a.check_out, a.check_in) - a.check_in)) / 3600 * coalesce(a.hourly_cost, 0)) from public.attendance a where a.project_id = p.id and a.partner_id is null), 0)
       )::numeric(14,2) as actual_cost
from public.projects p
join public.project_totals pt on pt.project_id = p.id;
comment on view public.project_financials is 'Prix de vente = quote_total + change_orders_sale. Marge prévue = prix de vente − (budget_cost + change_orders_cost). Marge réelle = prix de vente − actual_cost (sous-traitants, matériaux, main-d''œuvre propre : le plus élevé de l''engagé et du facturé).';

-- Par lot : vendu, coût budgété, engagé, facturé par les sous-traitants.
create or replace view public.project_lot_financials with (security_invoker = true) as
select l.id as lot_id, l.project_id, l.org_id, l.code, l.name, l.position, l.awarded_partner_id,
       coalesce((select sum(i.quantity * i.unit_price) from public.items i where i.lot_id = l.id and i.kind = 'item' and not exists (select 1 from public.items c where c.parent_id = i.id)), 0)::numeric(14,2) as quote_total,
       coalesce((select sum(i.quantity * coalesce(i.cost_price, 0)) from public.items i where i.lot_id = l.id and i.kind = 'item' and not exists (select 1 from public.items c where c.parent_id = i.id)), 0)::numeric(14,2) as budget_cost,
       coalesce((select sum(co.sale_amount) from public.change_orders co where co.lot_id = l.id and co.status in ('validated', 'executed')), 0)::numeric(14,2) as change_orders_sale,
       coalesce((select sum(co.cost_amount) from public.change_orders co where co.lot_id = l.id and co.status in ('validated', 'executed')), 0)::numeric(14,2) as change_orders_cost,
       coalesce((select sum(po.amount) from public.purchase_orders po where po.lot_id = l.id and po.kind <> 'materials' and po.status in ('sent', 'accepted')), 0)::numeric(14,2) as committed_subcontractors,
       coalesce((select sum(mo.quantity * (1 + mo.waste_pct / 100) * mo.unit_price) from public.material_orders mo join public.items i on i.id = mo.item_id where i.lot_id = l.id and mo.status in ('ordered', 'delivered', 'invoiced')), 0)::numeric(14,2) as committed_materials,
       coalesce((select sum(si.total_excl) from public.supplier_invoices si left join public.purchase_orders po on po.id = si.purchase_order_id
                 where coalesce(si.lot_id, po.lot_id) = l.id and si.status not in ('cancelled', 'disputed')), 0)::numeric(14,2) as supplier_invoiced,
       coalesce((select sum(i.quantity * i.unit_price * i.progress_pct / 100) from public.items i where i.lot_id = l.id and i.kind = 'item' and not exists (select 1 from public.items c where c.parent_id = i.id)), 0)::numeric(14,2) as progress_value
from public.lots l;
comment on view public.project_lot_financials is 'Vue financière par lot : vendu, coût budgété, avenants validés, engagé, facturé par les sous-traitants, valeur de l''avancement validé.';
