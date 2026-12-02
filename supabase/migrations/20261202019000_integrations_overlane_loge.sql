-- =============================================================================
-- BuildFlow v2 — 09 : INTÉGRATIONS (§ 11) — vues overlane_* et loge_works
-- -----------------------------------------------------------------------------
-- Même contrat que Loge : Overlane se connecte avec un compte technique GoTrue
-- (rôle interne « overlane » de l'entreprise) via /auth/v1/token, puis lit avec son
-- JWT et la clé anon :
--
--   overlane_companies(id, org_id, name, legal_form, vat, city)
--   overlane_kpis(company_id, kpi_key, period, value, trend)
--   overlane_alerts(company_id, fingerprint, kind, severity, title, detail, href,
--                  amount, rule_key, object_type, object_id, due_date)
--   overlane_tasks(company_id, fingerprint, title, detail, assignee_role, due_date,
--                 priority, href, amount)
--   overlane_contacts(company_id, external_ref, kind, name, email, phone, city,
--                    relation, object_label)
--
-- Ici company_id = identifiant de l'entreprise (organizations.id) : une entreprise
-- BuildFlow correspond à une société du groupe dans Overlane.
--
-- Le compte technique ne lit AUCUNE table (is_org_staff l'exclut) : les vues tournent
-- avec les droits de leur propriétaire et filtrent par overlane_can_read().
--
-- loge_works : coût des travaux par chantier lié à un bien de Loge (§ 11.2), lu par
-- Loge avec le même compte technique.
--
-- Idempotente : les vues sont recréées, aucune donnée.
-- =============================================================================

create or replace function public.app_base_url()
returns text language sql stable set search_path = public as $$
  select coalesce(nullif(current_setting('app.settings.buildflow_base_url', true), ''), 'https://buildflow.vibecodestudio.io');
$$;

create or replace function public.app_url(p_path text)
returns text language sql stable set search_path = public as $$
  select case
    when p_path is null or p_path = '' then public.app_base_url() || '/app'
    when p_path ~ '^https?://' then p_path
    when left(p_path, 1) = '/' then public.app_base_url() || p_path
    else public.app_base_url() || '/' || p_path
  end;
$$;

create or replace function public.fmt_eur(p numeric)
returns text language sql immutable set search_path = public as $$
  select case
    when p is null then ''
    when p = trunc(p) then replace(trim(to_char(p, 'FM999G999G999G990')), ',', ' ') || ' €'
    else replace(replace(trim(to_char(p, 'FM999G999G999G990D00')), ',', ' '), '.', ',') || ' €'
  end;
$$;

create or replace function public.overlane_can_read(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_org is not null and (public.is_service_context() or public.org_role_of(p_org) in ('overlane', 'admin'));
$$;
comment on function public.overlane_can_read(uuid) is 'Vrai pour le compte technique « overlane » de l''entreprise, un de ses administrateurs, ou service_role.';

-- -----------------------------------------------------------------------------
-- Chiffres par chantier (interne aux vues) : prix de vente, coûts, marge, reste à produire
-- -----------------------------------------------------------------------------
create or replace function public.overlane_project_figures(p_org uuid)
returns table (project_id uuid, name text, status public.project_status, planned_end date, contractual_end date,
               sale numeric, budget_cost numeric, committed numeric, invoiced numeric, late_days integer)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.status, p.planned_end_date, p.contractual_end_date,
         (pt.sale + coalesce(co.sale, 0))::numeric as sale,
         (pt.cost + coalesce(co.cost, 0))::numeric as budget_cost,
         (coalesce(po.amount, 0) + coalesce(mo.amount, 0) + coalesce(la.amount, 0))::numeric as committed,
         coalesce(inv.amount, 0)::numeric as invoiced,
         -- Retard : fin du planning (ou aujourd'hui si le chantier court encore) au-delà de la date de fin convenue
         coalesce(greatest(0,
           greatest(coalesce((select max(st.end_date) from public.schedule_tasks st where st.project_id = p.id and st.status <> 'cancelled'), p.planned_end_date, p.contractual_end_date),
                    case when p.status in ('active', 'reception') then current_date end)
           - coalesce(p.contractual_end_date, p.planned_end_date)), 0)::integer as late_days
  from public.projects p
  left join lateral (
    select coalesce(sum(i.quantity * i.unit_price), 0) as sale, coalesce(sum(i.quantity * coalesce(i.cost_price, 0)), 0) as cost
    from public.items i where i.project_id = p.id and i.kind = 'item' and not exists (select 1 from public.items c where c.parent_id = i.id)
  ) pt on true
  left join lateral (select sum(c.sale_amount) as sale, sum(c.cost_amount) as cost from public.change_orders c where c.project_id = p.id and c.status in ('validated', 'executed')) co on true
  left join lateral (select sum(o.amount) as amount from public.purchase_orders o where o.project_id = p.id and o.kind <> 'materials' and o.status in ('sent', 'accepted')) po on true
  left join lateral (select sum(m.quantity * (1 + m.waste_pct / 100) * m.unit_price) as amount from public.material_orders m where m.project_id = p.id and m.status in ('ordered', 'delivered', 'invoiced')) mo on true
  left join lateral (select sum(extract(epoch from (coalesce(a.check_out, a.check_in) - a.check_in)) / 3600 * coalesce(a.hourly_cost, 0)) as amount from public.attendance a where a.project_id = p.id and a.partner_id is null) la on true
  left join lateral (select sum(i.total_excl) as amount from public.invoices i where i.project_id = p.id and i.status in ('sent', 'partially_paid', 'paid')) inv on true
  where p.org_id = p_org and public.overlane_can_read(p_org);
$$;
revoke execute on function public.overlane_project_figures(uuid) from public, anon;

-- -----------------------------------------------------------------------------
-- KPI (clés du catalogue d'Overlane, module « construction »)
-- -----------------------------------------------------------------------------
create or replace function public.overlane_org_kpis(p_org uuid)
returns table (kpi_key text, period text, value numeric, trend numeric[])
language plpgsql stable security definer set search_path = public as $$
declare
  v_period text := to_char(current_date, 'YYYY-MM');
  v_trend numeric[];
begin
  if not public.overlane_can_read(p_org) then return; end if;

  return query
  with f as (select * from public.overlane_project_figures(p_org)),
       act as (select * from f where status in ('planned', 'active', 'paused', 'reception'))
  select 'build.sites_active', v_period, (select count(*) from f where status in ('active', 'reception'))::numeric, null::numeric[]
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

  -- Trésorerie prévisionnelle à 90 jours : à encaisser des clients moins à payer aux sous-traitants et fournisseurs
  return query select 'build.cash_forecast_90d'::text, v_period,
    (coalesce((select sum(i.total_incl - i.paid_amount) from public.invoices i
               where i.org_id = p_org and i.status in ('sent', 'partially_paid') and coalesce(i.due_date, current_date) <= current_date + 90), 0)
     - coalesce((select sum(si.total_incl) from public.supplier_invoices si
                 where si.org_id = p_org and si.status in ('received', 'to_attribute', 'checked', 'approved') and coalesce(si.due_date, current_date) <= current_date + 90), 0))::numeric,
    null::numeric[];
end $$;
revoke execute on function public.overlane_org_kpis(uuid) from public, anon;

-- -----------------------------------------------------------------------------
-- Alertes (§ 11.1) : retards, marge, avenants en attente, réserves en retard, documents expirés,
-- offres non remises, confirmations manquantes. Empreinte stable pour l'upsert côté Overlane.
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
  -- Engagements au-delà du budget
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
         public.app_url('/app/chantiers/' || c.project_id || '/finances'), c.sale_amount, 'change_order_pending_days', 'project', c.project_id, null::date
  from public.change_orders c join public.projects p on p.id = c.project_id
  where c.org_id = p_org and public.overlane_can_read(p_org) and c.status in ('priced', 'awaiting_approval') and c.updated_at < now() - interval '7 days'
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
revoke execute on function public.overlane_org_alerts(uuid) from public, anon;

-- -----------------------------------------------------------------------------
-- Vues
-- -----------------------------------------------------------------------------
drop view if exists public.overlane_companies;
create view public.overlane_companies with (security_barrier = true) as
select o.id, o.id as org_id, o.name, o.legal_form, o.vat, o.city
from public.organizations o
where public.overlane_can_read(o.id);

drop view if exists public.overlane_kpis;
create view public.overlane_kpis with (security_barrier = true) as
select o.id as company_id, k.kpi_key, k.period, k.value, k.trend
from public.organizations o
cross join lateral public.overlane_org_kpis(o.id) k
where public.overlane_can_read(o.id);

drop view if exists public.overlane_alerts;
create view public.overlane_alerts with (security_barrier = true) as
select o.id as company_id, a.fingerprint, a.kind, a.severity, a.title, a.detail, a.href, a.amount, a.rule_key, a.object_type, a.object_id, a.due_date
from public.organizations o
cross join lateral public.overlane_org_alerts(o.id) a
where public.overlane_can_read(o.id);

drop view if exists public.overlane_tasks;
create view public.overlane_tasks with (security_barrier = true) as
select t.org_id as company_id, 'buildflow:task:' || t.id as fingerprint, t.title, t.detail,
       'gestionnaire_chantier'::text as assignee_role, t.due_date, t.priority,
       public.app_url(case when t.project_id is not null then '/app/chantiers/' || t.project_id else '/app' end) as href,
       null::numeric as amount, t.id as task_id, t.origin
from public.tasks t
where t.status = 'open' and public.overlane_can_read(t.org_id);

drop view if exists public.overlane_contacts;
create view public.overlane_contacts with (security_barrier = true) as
select pa.org_id as company_id, 'buildflow:partner:' || pa.id as external_ref,
       case when pa.is_company then 'company' else 'person' end as kind,
       pa.name, pa.email, pa.phone, pa.city,
       case pa.kind when 'subcontractor' then 'sous-traitant' when 'client' then 'client' when 'architect' then 'architecte'
                    when 'supplier' then 'fournisseur' else pa.kind::text end as relation,
       (select string_agg(p.name, ', ' order by p.name) from public.projects p
         where p.client_partner_id = pa.id or exists (select 1 from public.project_members pm where pm.project_id = p.id and pm.partner_id = pa.id)) as object_label
from public.partners pa
where pa.status = 'active' and public.overlane_can_read(pa.org_id);

-- -----------------------------------------------------------------------------
-- Lien Immobilier ↔ Construction (§ 11.2)
-- -----------------------------------------------------------------------------
-- Du chantier vers le bien : coût des travaux par chantier rattaché à un bien de Loge.
drop view if exists public.loge_works;
create view public.loge_works with (security_barrier = true) as
select p.org_id as company_id, p.id as project_id, p.code, p.name, p.status::text as status,
       p.loge_org_slug, p.loge_property_id, p.loge_property_label,
       p.start_date, p.planned_end_date, p.actual_end_date,
       round(f.sale, 2) as budget,                 -- prix convenu des travaux (devis + avenants validés), HT
       round(f.committed, 2) as committed,         -- coûts engagés par l'entreprise, HT
       round(f.invoiced, 2) as invoiced,           -- facturé au propriétaire, HT : c'est ce montant qui entre dans le coût du bien
       public.app_url('/app/chantiers/' || p.id) as href,
       p.updated_at
from public.projects p
join lateral (select * from public.overlane_project_figures(p.org_id) x where x.project_id = p.id) f on true
where p.loge_property_id is not null and public.overlane_can_read(p.org_id);
comment on view public.loge_works is 'Travaux par chantier lié à un bien de Loge (loge_org_slug + loge_property_id). Lu par Loge avec le compte technique de l''entreprise.';

-- Du bien vers le chantier : une demande envoyée depuis la fiche d'un bien crée un chantier déjà lié au bien.
-- Appelée par Loge avec le compte technique (rôle overlane) de l'entreprise, ou par service_role.
-- Rejouable : la même référence externe rend le chantier déjà créé.
create or replace function public.loge_create_request(
  p_org uuid, p_loge_org_slug text, p_loge_property_id text, p_property_label text,
  p_title text, p_description text default '', p_kind text default 'quote_request',
  p_address text default '', p_postal_code text default '', p_city text default '',
  p_requested_by text default '', p_external_ref text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_project uuid;
  v_ref text := coalesce(nullif(p_external_ref, ''), 'loge:' || p_loge_org_slug || ':' || p_loge_property_id || ':' || md5(p_title || coalesce(p_description, '')));
begin
  if not (public.is_service_context() or public.org_role_of(p_org) in ('overlane', 'admin', 'works_manager')) then
    raise exception 'Accès refusé';
  end if;
  select id into v_project from public.projects where org_id = p_org and external_ref = v_ref;
  if v_project is null then
    insert into public.projects (org_id, name, description, status, detail_level, address, postal_code, city,
                                 loge_org_slug, loge_property_id, loge_property_label, source, external_ref)
    values (p_org, p_title, coalesce(p_description, ''), 'lead',
            case when p_kind = 'intervention' then 'simple' else 'full' end,
            coalesce(p_address, ''), coalesce(p_postal_code, ''), coalesce(p_city, ''),
            p_loge_org_slug, p_loge_property_id, p_property_label, 'loge_request', v_ref)
    returning id into v_project;
    insert into public.tasks (org_id, project_id, title, detail, priority, origin, ref_type, ref_id)
    values (p_org, v_project, 'Demande reçue de Loge : ' || p_title,
            trim(both ' ' from coalesce(p_property_label, '') || case when coalesce(p_requested_by, '') <> '' then ' · demandé par ' || p_requested_by else '' end || case when coalesce(p_description, '') <> '' then E'\n' || p_description else '' end),
            'high', 'loge_request', 'project', v_project);
  end if;
  return jsonb_build_object('project_id', v_project, 'href', public.app_url('/app/chantiers/' || v_project), 'external_ref', v_ref);
end $$;
comment on function public.loge_create_request(uuid, text, text, text, text, text, text, text, text, text, text, text) is 'Crée (ou retrouve) un chantier lié à un bien de Loge à partir d''une demande : intervention, demande de devis ou autre. Rend son identifiant et son lien.';
