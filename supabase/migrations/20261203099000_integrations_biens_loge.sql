-- =============================================================================
-- BuildFlow v2 — intégrations : liste des biens de Loge proposés à la création d'un chantier (§ 11.2).
--
-- Recopiée toutes les dix minutes par Overlane (edge function works-link-sync, clé de service), pour les
-- entreprises dont un administrateur dirige aussi un espace Loge. BuildFlow ne lit jamais Loge directement.
-- Lecture seule pour les comptes : aucune policy d'écriture, seul le rôle de service écrit. Rejouable.
-- =============================================================================
create table if not exists public.loge_properties (
  id               uuid primary key default gen_random_uuid(),
  org_id           uuid not null references public.organizations(id) on delete cascade,
  loge_org_slug    text not null,
  loge_property_id text not null,
  label            text not null default '',
  address          text not null default '',
  postal_code      text not null default '',
  city             text not null default '',
  synced_at        timestamptz not null default now(),
  unique (org_id, loge_org_slug, loge_property_id)
);
comment on table public.loge_properties is 'Biens de Loge que l''entreprise peut lier à un chantier. Écrite par Overlane (rôle de service) ; lecture seule pour les comptes.';
create index if not exists loge_properties_org_idx on public.loge_properties(org_id);

alter table public.loge_properties enable row level security;
drop policy if exists loge_properties_select on public.loge_properties;
create policy loge_properties_select on public.loge_properties for select to authenticated using (public.is_org_staff(org_id));
-- setup.sh donne tous les droits de table aux comptes connectés : sans policy d'écriture, la RLS refuse toute écriture.
notify pgrst, 'reload schema';
