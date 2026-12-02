-- =============================================================================
-- BuildFlow v2 — correctif de sécurité : is_service_context() ne doit pas se fier à current_user.
--
-- Appelée depuis une fonction « security definer » (overlane_can_read, create_access_token, loge_create_request),
-- current_user vaut le propriétaire de la fonction : le test était donc vrai pour TOUT compte connecté, et un compte
-- technique lisait les indicateurs de toutes les entreprises. Constaté à la vérification en ligne du 2 décembre 2026,
-- avant toute donnée réelle.
--
-- Contexte de service désormais :
--   - une requête de l'API portant la clé service_role (rôle du jeton), ou
--   - une session ouverte directement sur la base par un rôle d'administration (scripts du serveur, sauvegardes) :
--     session_user, lui, ne change pas dans une fonction « security definer », et l'API se connecte en « authenticator ».
-- =============================================================================
create or replace function public.is_service_context()
returns boolean language sql stable set search_path = public as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'role', '') = 'service_role'
      or (coalesce(current_setting('request.jwt.claims', true), '') = ''
          and coalesce(current_setting('request.jwt.claim.role', true), '') = ''
          and session_user in ('supabase_admin', 'postgres'));
$$;
comment on function public.is_service_context() is 'Vrai pour la clé service_role de l''API ou une session directe d''administration. Ne se fie jamais à current_user (faux dans une fonction security definer).';
