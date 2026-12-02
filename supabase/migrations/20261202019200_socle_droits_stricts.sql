-- =============================================================================
-- BuildFlow v2 — correctif de sécurité : un droit n'est jamais « inconnu ».
--
-- org_role_of() rend NULL pour un compte étranger à l'entreprise ; « NULL in (...) » vaut NULL, et en plpgsql
-- « if not (NULL) then raise » ne lève rien. Un compte d'une autre entreprise obtenait ainsi un lien à jeton ou
-- créait une demande de travaux chez autrui. (Dans une policy ou un WHERE, NULL refuse : la RLS n'était pas touchée.)
-- Constaté à la vérification en ligne du 2 décembre 2026, avant toute donnée réelle.
--
--  1. Les fonctions de droit rendent toujours vrai ou faux.
--  2. Les contrôles en plpgsql passent par coalesce(..., false).
--  3. Les fonctions internes (appelées par des vues, des triggers ou d'autres fonctions) portent un commentaire
--     qui commence par « [interne] » : setup.sh leur retire le droit d'exécution pour les comptes connectés.
-- =============================================================================

-- 1. Droits internes à l'entreprise ------------------------------------------------
create or replace function public.is_org_staff(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.org_role_of(p_org) in ('admin', 'works_manager', 'site_manager', 'accountant'), false);
$$;
create or replace function public.can_edit_org(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.org_role_of(p_org) in ('admin', 'works_manager', 'site_manager'), false);
$$;
create or replace function public.is_org_admin(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.org_role_of(p_org) = 'admin', false);
$$;
create or replace function public.can_see_costs(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.org_role_of(p_org) in ('admin', 'works_manager', 'accountant'), false);
$$;
create or replace function public.can_edit_costs(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.org_role_of(p_org) in ('admin', 'works_manager'), false);
$$;
create or replace function public.can_see_invoicing(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.org_role_of(p_org) in ('admin', 'accountant'), false);
$$;

-- Droits par chantier ---------------------------------------------------------------
create or replace function public.is_project_staff(p_project uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.is_org_staff((select org_id from public.projects where id = p_project)), false);
$$;
create or replace function public.is_project_worker(p_project uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.org_role_of((select org_id from public.projects where id = p_project)) = 'worker', false);
$$;
create or replace function public.can_view_project(p_project uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.is_project_staff(p_project) or public.is_project_member(p_project) or public.is_project_worker(p_project), false);
$$;
create or replace function public.sees_sale_prices(p_project uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.is_project_staff(p_project)
      or public.my_project_role(p_project) in ('client', 'architect', 'project_manager', 'general_contractor'), false);
$$;

-- Lecture par Overlane et Loge -------------------------------------------------------
create or replace function public.overlane_can_read(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(p_org is not null and (public.is_service_context() or public.org_role_of(p_org) in ('overlane', 'admin')), false);
$$;

-- 2. Contrôles en plpgsql ------------------------------------------------------------
create or replace function public.create_access_token(p_org uuid, p_purpose text, p_project uuid default null, p_target_type text default null, p_target_id uuid default null, p_partner uuid default null, p_member uuid default null, p_days integer default 30)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare v_token text := encode(gen_random_bytes(24), 'hex');
begin
  if not coalesce(public.can_edit_org(p_org) or public.is_service_context(), false) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  insert into public.access_tokens (org_id, project_id, member_id, partner_id, purpose, target_type, target_id, token_hash, expires_at, created_by)
  values (p_org, p_project, p_member, p_partner, p_purpose, p_target_type, p_target_id,
          encode(digest(v_token, 'sha256'), 'hex'), now() + make_interval(days => p_days), auth.uid());
  return v_token;
end $$;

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
  if not coalesce(public.is_service_context() or public.org_role_of(p_org) in ('overlane', 'admin', 'works_manager'), false) then
    raise exception 'Accès refusé' using errcode = '42501';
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

create or replace function public.overlane_org_kpis(p_org uuid)
returns table (kpi_key text, period text, value numeric, trend numeric[])
language plpgsql stable security definer set search_path = public as $$
declare
  v_period text := to_char(current_date, 'YYYY-MM');
  v_trend numeric[];
begin
  if not coalesce(public.overlane_can_read(p_org), false) then return; end if;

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

-- 3. Fonctions internes : pas d'appel direct par l'API ---------------------------------
comment on function public.audit(uuid, uuid, text, text, uuid, jsonb, jsonb, text, text) is '[interne] Écrit une ligne du journal d''audit. À appeler depuis les fonctions (security definer) et les triggers des modules, jamais depuis l''application.';
comment on function public.resolve_access_token(text, text) is '[interne] Résout un jeton pour une fonction token_* : rend la ligne si le jeton est valide pour l''usage demandé, et compte l''utilisation.';
comment on function public.seed_org_defaults(uuid) is '[interne] Classes de prix par défaut d''une nouvelle entreprise (create-org.sh, seed.sql).';
comment on function public.overlane_project_figures(uuid) is '[interne] Chiffres par chantier, pour les vues overlane_* et loge_works.';
comment on function public.overlane_org_kpis(uuid) is '[interne] Indicateurs d''une entreprise, pour la vue overlane_kpis.';
comment on function public.overlane_org_alerts(uuid) is '[interne] Alertes d''une entreprise, pour la vue overlane_alerts.';
comment on function public.bf_enable_rls(text, text, text) is '[interne] Outil de migration : active la RLS d''une table à org_id et pose les quatre policies standard (lecture p_read, écriture p_write).';
comment on function public.bf_project_table(text, text, text) is '[interne] Outil de migration : à appeler après la création d''une table de chantier (colonnes org_id et project_id).';

do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and coalesce(obj_description(p.oid, 'pg_proc'), '') like '[interne]%' loop
    execute format('revoke execute on function %s from authenticated, anon, public', r.sig);
  end loop;
end $$;
