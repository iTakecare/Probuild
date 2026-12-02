-- =============================================================================
-- BuildFlow v2 — intégrations : les chiffres du module Finances remontent vers Overlane et Loge (§ 11.1, 11.2).
--   overlane_kpis   : tendance sur 12 mois des chantiers en cours ; trésorerie à 90 jours sur les restes dus
--                     (factures émises non soldées et factures préparées, moins factures reçues non payées)
--   overlane_alerts : factures client échues, retenue art. 30bis à opérer ; lien direct vers l'écran concerné
--   overlane_tasks  : tâches calculées (facture à contrôler, à émettre, à relancer ; facture reçue à valider, à payer ; avenant à valider)
--   overlane_contacts : relation dans le vocabulaire d'Overlane (sous_traitant)
--   loge_works      : payé, facturé TVA comprise, fin convenue (colonnes ajoutées en fin de liste)
-- Aucune colonne existante n'est renommée ni retirée. Rejouable.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- KPI
-- -----------------------------------------------------------------------------
create or replace function public.overlane_org_kpis(p_org uuid)
returns table (kpi_key text, period text, value numeric, trend numeric[])
language plpgsql stable security definer set search_path = public as $$
declare
  v_period text := to_char(current_date, 'YYYY-MM');
  v_trend numeric[];
  v_sites numeric[];
  v_active numeric;
begin
  if not coalesce(public.overlane_can_read(p_org), false) then return; end if;

  -- Chantiers en cours à la fin de chaque mois, d'après leurs dates de début et de fin réelles (12 mois, du plus ancien au plus récent).
  -- Le dernier point est le nombre d'aujourd'hui, d'après le statut.
  select count(*) into v_active from public.projects p where p.org_id = p_org and p.status in ('active', 'reception');
  select array_agg(s.n order by m.month) into v_sites
  from generate_series(date_trunc('month', current_date) - interval '11 months', date_trunc('month', current_date), interval '1 month') as m(month)
  cross join lateral (
    select count(*)::numeric as n from public.projects p
    where p.org_id = p_org and p.status in ('active', 'paused', 'reception', 'closed') and p.start_date is not null
      and p.start_date < (m.month + interval '1 month')::date
      and (p.actual_end_date is null or p.actual_end_date >= m.month::date)
      and (p.status <> 'closed' or p.actual_end_date is not null)
  ) s;
  v_sites[array_length(v_sites, 1)] := v_active;

  return query
  with f as (select * from public.overlane_project_figures(p_org)),
       act as (select * from f where status in ('planned', 'active', 'paused', 'reception'))
  select 'build.sites_active', v_period, v_active, v_sites
  union all
  select 'build.sites_late', v_period, (select count(*) from f where status in ('active', 'reception') and late_days > 0)::numeric, null::numeric[]
  union all
  -- Carnet : montant signé restant à produire (prix de vente des chantiers ouverts moins ce qui est facturé)
  select 'build.backlog', v_period, coalesce((select sum(greatest(sale - invoiced, 0)) from act), 0)::numeric, null::numeric[]
  union all
  -- Marge prévue moyenne pondérée des chantiers ouverts, en %
  select 'build.margin', v_period,
         coalesce((select round(100 * sum(sale - greatest(budget_cost, committed)) / nullif(sum(sale), 0), 1) from act where sale > 0), 0)::numeric, null::numeric[]
  union all
  select 'build.change_orders_pending', v_period,
         (select count(*) from public.change_orders c where c.org_id = p_org and c.status in ('priced', 'awaiting_approval'))::numeric, null::numeric[]
  union all
  select 'build.open_points', v_period,
         ((select count(*) from public.reserves r where r.org_id = p_org and r.status in ('open', 'assigned', 'fixed'))
          + (select count(*) from public.plan_annotations pa where pa.org_id = p_org and pa.status = 'open'))::numeric, null::numeric[];

  -- Facturé ce mois, avec les 12 derniers mois en tendance (du plus ancien au plus récent)
  select array_agg(coalesce(s.amount, 0) order by m.month) into v_trend
  from generate_series(date_trunc('month', current_date) - interval '11 months', date_trunc('month', current_date), interval '1 month') as m(month)
  left join lateral (
    select sum(i.total_excl) as amount from public.invoices i
    where i.org_id = p_org and i.status in ('sent', 'partially_paid', 'paid') and date_trunc('month', i.issue_date) = m.month
  ) s on true;
  return query select 'build.invoiced_month'::text, v_period, v_trend[array_length(v_trend, 1)], v_trend;

  -- Trésorerie prévisionnelle à 90 jours (§ 11.1) : factures client à encaisser et à émettre, moins factures
  -- des sous-traitants et fournisseurs à payer. Une échéance dépassée ou absente compte ; au-delà de 90 jours, non.
  return query select 'build.cash_forecast_90d'::text, v_period,
    (coalesce((select sum(i.total_incl - i.paid_amount) from public.invoices i
               where i.org_id = p_org and i.status in ('sent', 'partially_paid') and coalesce(i.due_date, current_date) <= current_date + 90), 0)
     + coalesce((select sum(i.total_incl) from public.invoices i
                 where i.org_id = p_org and i.status in ('draft', 'controlled') and i.kind <> 'credit_note'), 0)
     - coalesce((select sum(si.total_incl - si.paid_amount) from public.supplier_invoices si
                 where si.org_id = p_org and si.status in ('received', 'to_attribute', 'checked', 'approved') and coalesce(si.due_date, current_date) <= current_date + 90), 0))::numeric,
    null::numeric[];
end $$;
comment on function public.overlane_org_kpis(uuid) is 'Indicateurs d''une entreprise, pour la vue overlane_kpis. Ne rend rien sans overlane_can_read(p_org).';
revoke execute on function public.overlane_org_kpis(uuid) from public, anon;
grant execute on function public.overlane_org_kpis(uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Alertes : les règles existantes, le lien de l'avenant vers sa vue, et deux alertes de facturation
-- -----------------------------------------------------------------------------
create or replace function public.overlane_org_alerts(p_org uuid)
returns table (fingerprint text, kind text, severity text, title text, detail text, href text, amount numeric,
               rule_key text, object_type text, object_id uuid, due_date date)
language sql stable security definer set search_path = public as $$
  -- Chantier en retard
  select 'buildflow:site_late:' || f.project_id, 'alert', case when f.late_days > 10 then 'critical' else 'warning' end,
         'Chantier en retard : ' || f.name, f.late_days || ' jour(s) au-delà de la date de fin convenue',
         public.app_url('/app/chantiers/' || f.project_id), null::numeric, 'site_late_days', 'project', f.project_id, coalesce(f.contractual_end, f.planned_end)
  from public.overlane_project_figures(p_org) f
  where f.status in ('active', 'reception') and f.late_days > 0
  union all
  -- Engagements au-delà du budget (avenants validés compris dans le budget)
  select 'buildflow:site_budget:' || f.project_id, 'alert', 'critical',
         'Dépassement de budget : ' || f.name,
         'Engagé ' || public.fmt_eur(round(f.committed)) || ' pour un budget de ' || public.fmt_eur(round(f.budget_cost)),
         public.app_url('/app/chantiers/' || f.project_id || '/finances'), round(f.committed - f.budget_cost, 2), 'site_budget_overrun_pct', 'project', f.project_id, null::date
  from public.overlane_project_figures(p_org) f
  where f.status in ('planned', 'active', 'paused', 'reception') and f.budget_cost > 0 and f.committed > f.budget_cost * 1.05
  union all
  -- Marge prévue sous 12 %
  select 'buildflow:site_margin:' || f.project_id, 'alert', 'warning',
         'Marge faible : ' || f.name,
         'Marge prévue de ' || round(100 * (f.sale - greatest(f.budget_cost, f.committed)) / f.sale, 1) || ' %',
         public.app_url('/app/chantiers/' || f.project_id || '/finances'), round(f.sale - greatest(f.budget_cost, f.committed), 2), 'site_margin_below_pct', 'project', f.project_id, null::date
  from public.overlane_project_figures(p_org) f
  where f.status in ('planned', 'active', 'paused', 'reception') and f.sale > 0
    and (f.sale - greatest(f.budget_cost, f.committed)) / f.sale < 0.12
  union all
  -- Avenant chiffré en attente depuis plus de 7 jours
  select 'buildflow:change_order:' || c.id, 'decision', 'warning',
         'Avenant à valider : ' || c.title, p.name || ' · ' || public.fmt_eur(c.sale_amount) || ' · en attente depuis le ' || to_char(c.updated_at, 'DD/MM/YYYY'),
         public.app_url('/app/chantiers/' || c.project_id || '/finances?vue=avenants'), c.sale_amount, 'change_order_pending_days', 'project', c.project_id, null::date
  from public.change_orders c join public.projects p on p.id = c.project_id
  where c.org_id = p_org and public.overlane_can_read(p_org) and c.status in ('priced', 'awaiting_approval') and c.updated_at < now() - interval '7 days'
  union all
  -- Facture client échue
  select 'buildflow:invoice_overdue:' || i.id, 'alert', case when i.due_date < current_date - 30 then 'critical' else 'warning' end,
         'Facture échue : ' || i.number, p.name || ' · reste dû ' || public.fmt_eur(i.total_incl - i.paid_amount) || ' · échéance le ' || to_char(i.due_date, 'DD/MM/YYYY'),
         public.app_url('/app/chantiers/' || i.project_id || '/finances?vue=factures'), i.total_incl - i.paid_amount, null::text, 'project', i.project_id, i.due_date
  from public.invoices i join public.projects p on p.id = i.project_id
  where i.org_id = p_org and public.overlane_can_read(p_org) and i.status in ('sent', 'partially_paid') and i.due_date < current_date
  union all
  -- Article 30bis : une attestation manque pour une facture de sous-traitant à payer
  select 'buildflow:art30bis:' || si.id, 'alert', 'warning',
         'Retenue art. 30bis à opérer : ' || coalesce(pa.name, 'sous-traitant'),
         p.name || ' · facture ' || coalesce(nullif(si.number, ''), 'sans numéro') || ' de ' || public.fmt_eur(si.total_incl) || ' · attestation ONSS ou fiscale manquante',
         public.app_url('/app/chantiers/' || si.project_id || '/finances?vue=recues'), si.total_incl - si.paid_amount, null::text, 'project', si.project_id, si.due_date
  from public.supplier_invoices si join public.projects p on p.id = si.project_id left join public.partners pa on pa.id = si.partner_id
  where si.org_id = p_org and public.overlane_can_read(p_org) and si.withholding_30bis and si.status in ('checked', 'approved')
  union all
  -- Réserve dont le délai de résolution est dépassé
  select 'buildflow:reserve_late:' || r.id, 'alert', 'warning',
         'Réserve en retard : ' || r.title, p.name || ' · à lever pour le ' || to_char(r.due_date, 'DD/MM/YYYY'),
         public.app_url('/app/chantiers/' || r.project_id || '/suivi'), null::numeric, null::text, 'project', r.project_id, r.due_date
  from public.reserves r join public.projects p on p.id = r.project_id
  where r.org_id = p_org and public.overlane_can_read(p_org) and r.status in ('open', 'assigned') and r.due_date < current_date
  union all
  -- Document de sous-traitant expiré ou qui expire dans 30 jours
  select 'buildflow:partner_doc:' || d.id, 'alert', case when d.expires_at < current_date then 'critical' else 'warning' end,
         'Document ' || case when d.expires_at < current_date then 'expiré' else 'bientôt expiré' end || ' : ' || pa.name,
         coalesce(nullif(d.label, ''), d.kind) || ' · échéance le ' || to_char(d.expires_at, 'DD/MM/YYYY'),
         public.app_url('/app/partenaires/' || pa.id), null::numeric, null::text, null::text, null::uuid, d.expires_at
  from public.partner_documents d join public.partners pa on pa.id = d.partner_id
  where d.org_id = p_org and public.overlane_can_read(p_org) and d.status = 'validated' and d.expires_at < current_date + 30
  union all
  -- Appel d'offres échu avec des offres non remises
  select 'buildflow:tender_missing:' || t.id, 'alert', 'warning',
         'Offres non remises : ' || t.title,
         p.name || ' · ' || (select count(*) from public.tender_invitations ti where ti.tender_id = t.id and ti.status in ('invited', 'viewed')) || ' sous-traitant(s) sans réponse à l''échéance du ' || to_char(t.deadline, 'DD/MM/YYYY'),
         public.app_url('/app/chantiers/' || t.project_id || '/consultations'), null::numeric, null::text, 'project', t.project_id, t.deadline::date
  from public.tenders t join public.projects p on p.id = t.project_id
  where t.org_id = p_org and public.overlane_can_read(p_org) and t.status = 'sent' and t.deadline < now()
    and exists (select 1 from public.tender_invitations ti where ti.tender_id = t.id and ti.status in ('invited', 'viewed'))
  union all
  -- Confirmation de venue manquante à l'échéance
  select 'buildflow:confirm_missing:' || st.id, 'alert', 'warning',
         'Confirmation manquante : ' || st.name, p.name || ' · début le ' || to_char(st.start_date, 'DD/MM/YYYY'),
         public.app_url('/app/chantiers/' || st.project_id || '/planning'), null::numeric, null::text, 'project', st.project_id, st.confirmation_due
  from public.schedule_tasks st join public.projects p on p.id = st.project_id
  where st.org_id = p_org and public.overlane_can_read(p_org) and st.status = 'planned'
    and st.confirmation_status = 'pending' and st.confirmation_due < current_date;
$$;
comment on function public.overlane_org_alerts(uuid) is 'Alertes d''une entreprise, pour la vue overlane_alerts. Ne rend rien sans overlane_can_read(p_org).';
revoke execute on function public.overlane_org_alerts(uuid) from public, anon;
grant execute on function public.overlane_org_alerts(uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Tâches : celles de la table tasks, et celles que la facturation fait naître (calculées, jamais stockées)
-- -----------------------------------------------------------------------------
create or replace view public.overlane_tasks with (security_barrier = true) as
select t.org_id as company_id, 'buildflow:task:' || t.id as fingerprint, t.title, t.detail,
       'gestionnaire_chantier'::text as assignee_role, t.due_date, t.priority,
       public.app_url(case when t.project_id is not null then '/app/chantiers/' || t.project_id else '/app' end) as href,
       null::numeric as amount, t.id as task_id, t.origin
from public.tasks t
where t.status = 'open' and public.overlane_can_read(t.org_id)
union all
-- Facture client préparée : à contrôler par l'administrateur, puis à émettre
select i.org_id, 'buildflow:invoice_todo:' || i.id,
       case when i.status = 'draft' then 'Facture à contrôler : ' else 'Facture à émettre : ' end || p.name,
       public.fmt_eur(i.total_incl) || ' TVA comprise', 'dirigeant'::text, null::date, 'normal'::text,
       public.app_url('/app/chantiers/' || i.project_id || '/finances?vue=factures'), i.total_incl, null::uuid, 'finances'::text
from public.invoices i join public.projects p on p.id = i.project_id
where i.status in ('draft', 'controlled') and public.overlane_can_read(i.org_id)
union all
-- Facture client échue : à relancer
select i.org_id, 'buildflow:invoice_chase:' || i.id, 'Relancer la facture ' || i.number,
       p.name || ' · reste dû ' || public.fmt_eur(i.total_incl - i.paid_amount) || case when i.reminder_count > 0 then ' · ' || i.reminder_count || ' relance(s) déjà faite(s)' else '' end,
       'dirigeant'::text, i.due_date, case when i.due_date < current_date - 30 then 'critical' else 'high' end::text,
       public.app_url('/app/chantiers/' || i.project_id || '/finances?vue=factures'), i.total_incl - i.paid_amount, null::uuid, 'finances'::text
from public.invoices i join public.projects p on p.id = i.project_id
where i.status in ('sent', 'partially_paid') and i.due_date < current_date and public.overlane_can_read(i.org_id)
union all
-- Facture reçue : à valider pour paiement par le gestionnaire, puis à payer
select si.org_id, 'buildflow:supplier_invoice:' || si.id,
       case when si.status = 'approved' then 'Facture à payer : ' else 'Facture à valider pour paiement : ' end || coalesce(pa.name, 'tiers non renseigné'),
       p.name || ' · ' || coalesce(nullif(si.number, ''), 'sans numéro') || ' · ' || public.fmt_eur(si.total_incl - si.paid_amount)
         || case when si.withholding_30bis then ' · retenue art. 30bis à opérer' else '' end,
       case when si.status = 'approved' then 'dirigeant' else 'gestionnaire_chantier' end::text, si.due_date,
       case when si.due_date < current_date then 'high' else 'normal' end::text,
       public.app_url('/app/chantiers/' || si.project_id || '/finances?vue=recues'), si.total_incl - si.paid_amount, null::uuid, 'finances'::text
from public.supplier_invoices si join public.projects p on p.id = si.project_id left join public.partners pa on pa.id = si.partner_id
where si.status in ('received', 'checked', 'approved') and public.overlane_can_read(si.org_id)
union all
-- Avenant chiffré : à valider par le gestionnaire du chantier
select c.org_id, 'buildflow:change_order_todo:' || c.id, 'Avenant à valider : ' || c.title,
       p.name || ' · ' || c.number || ' · ' || public.fmt_eur(c.sale_amount) || case when c.delay_days <> 0 then ' · ' || c.delay_days || ' jour(s) de délai' else '' end
         || case when c.status = 'awaiting_approval' then ' · accord du client demandé' else '' end,
       'gestionnaire_chantier'::text, null::date, 'normal'::text,
       public.app_url('/app/chantiers/' || c.project_id || '/finances?vue=avenants'), c.sale_amount, null::uuid, 'finances'::text
from public.change_orders c join public.projects p on p.id = c.project_id
where c.status in ('priced', 'awaiting_approval') and public.overlane_can_read(c.org_id);
comment on view public.overlane_tasks is 'Tâches ouvertes d''une entreprise pour Overlane : la table tasks et les tâches calculées de la facturation (origin = finances, task_id nul).';

-- -----------------------------------------------------------------------------
-- Contacts : la relation suit le vocabulaire d'Overlane (sous_traitant, et non « sous-traitant »)
-- -----------------------------------------------------------------------------
create or replace view public.overlane_contacts with (security_barrier = true) as
select pa.org_id as company_id, 'buildflow:partner:' || pa.id as external_ref,
       case when pa.is_company then 'company' else 'person' end as kind,
       pa.name, pa.email, pa.phone, pa.city,
       case pa.kind when 'subcontractor' then 'sous_traitant' when 'client' then 'client' when 'architect' then 'architecte'
                    when 'supplier' then 'fournisseur' else pa.kind::text end as relation,
       (select string_agg(p.name, ', ' order by p.name) from public.projects p
         where p.client_partner_id = pa.id or exists (select 1 from public.project_members pm where pm.project_id = p.id and pm.partner_id = pa.id)) as object_label
from public.partners pa
where pa.status = 'active' and public.overlane_can_read(pa.org_id);

-- -----------------------------------------------------------------------------
-- Lien Immobilier : payé par le propriétaire, facturé TVA comprise, fin convenue (ajoutés en fin de liste)
-- -----------------------------------------------------------------------------
create or replace view public.loge_works with (security_barrier = true) as
select p.org_id as company_id, p.id as project_id, p.code, p.name, p.status::text as status,
       p.loge_org_slug, p.loge_property_id, p.loge_property_label,
       p.start_date, p.planned_end_date, p.actual_end_date,
       round(f.sale, 2) as budget,                 -- prix convenu des travaux (devis + avenants validés), HT
       round(f.committed, 2) as committed,         -- coûts engagés par l'entreprise, HT
       round(f.invoiced, 2) as invoiced,           -- facturé au propriétaire, HT : c'est ce montant qui entre dans le coût du bien
       public.app_url('/app/chantiers/' || p.id) as href,
       p.updated_at,
       -- Ajouts
       coalesce((select sum(i.paid_amount) from public.invoices i where i.project_id = p.id and i.status in ('sent', 'partially_paid', 'paid')), 0)::numeric(14,2) as paid,                -- payé par le propriétaire, TVA comprise
       coalesce((select sum(i.total_incl) from public.invoices i where i.project_id = p.id and i.status in ('sent', 'partially_paid', 'paid')), 0)::numeric(14,2) as invoiced_incl,       -- facturé au propriétaire, TVA comprise
       p.contractual_end_date
from public.projects p
join lateral (select * from public.overlane_project_figures(p.org_id) x where x.project_id = p.id) f on true
where p.loge_property_id is not null and public.overlane_can_read(p.org_id);
comment on view public.loge_works is 'Travaux par chantier lié à un bien de Loge (loge_org_slug + loge_property_id) : budget, engagé, facturé, payé, statut, dates, lien. Lu par Loge avec le compte technique de l''entreprise.';
