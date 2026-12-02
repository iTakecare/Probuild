#!/usr/bin/env bash
# Crée une entreprise réelle dans la stack buildflow-supabase du VPS, avec son premier administrateur
# et le compte technique en lecture seule qu'Overlane (et Loge) utilisent. Idempotent : comptes et entreprise
# déjà présents sont réutilisés, un mot de passe existant n'est jamais écrasé.
#
#   ORG_NAME="NDU Construct" ORG_SHORT="NDU" EMAIL="prenom@entreprise.be" FULL_NAME="Prénom Nom" bash create-org.sh
#
# Variables facultatives : SLUG (dérivé du nom), KIND (general par défaut ; subcontractor, architect…), PASSWORD (généré sinon),
# OVERLANE_EMAIL (défaut overlane@<slug>.buildflow), OVERLANE_PASSWORD (généré sinon).
# Les mots de passe ne sont pas affichés : ils sont écrits dans /root/buildflow-<slug>-acces.txt (lisible par root seulement).
set -euo pipefail
cd "$(dirname "$0")"
[[ -f .env ]] || { echo "Pas de .env : la stack n'est pas installée ici."; exit 1; }
: "${ORG_NAME:?ORG_NAME manquant}"; : "${EMAIL:?EMAIL manquant}"; : "${FULL_NAME:?FULL_NAME manquant}"
ORG_SHORT="${ORG_SHORT:-$ORG_NAME}"
KIND="${KIND:-general}"
SLUG="${SLUG:-$(echo "$ORG_NAME" | iconv -f utf8 -t ascii//TRANSLIT 2>/dev/null | tr '[:upper:]' '[:lower:]' | sed -E 's/[^a-z0-9]+/-/g; s/^-|-$//g')}"
EMAIL="$(echo "$EMAIL" | tr '[:upper:]' '[:lower:]' | xargs)"
PASSWORD="${PASSWORD:-$(openssl rand -base64 24 | tr -d '/+=' | cut -c1-20)}"
OVERLANE_EMAIL="$(echo "${OVERLANE_EMAIL:-overlane@${SLUG}.buildflow}" | tr '[:upper:]' '[:lower:]' | xargs)"
OVERLANE_PASSWORD="${OVERLANE_PASSWORD:-$(openssl rand -base64 24 | tr -d '/+=' | cut -c1-20)}"
OUT="/root/buildflow-${SLUG}-acces.txt"
POSTGRES_DB="$(grep -E '^POSTGRES_DB=' .env | cut -d= -f2-)"
POSTGRES_PASSWORD="$(grep -E '^POSTGRES_PASSWORD=' .env | cut -d= -f2-)"
psql_exec() { docker exec -i -e PGPASSWORD="$POSTGRES_PASSWORD" buildflow-db psql -h 127.0.0.1 -U supabase_admin -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -q "$@"; }

echo "▶ Entreprise « ${ORG_NAME} » (${SLUG}), administrateur ${EMAIL}, compte technique ${OVERLANE_EMAIL}…"
TMP="$(mktemp)"; trap 'rm -f -- "${TMP:?}"' EXIT
psql_exec -v org_name="$ORG_NAME" -v org_short="$ORG_SHORT" -v slug="$SLUG" -v kind="$KIND" \
  -v email="$EMAIL" -v full_name="$FULL_NAME" -v password="$PASSWORD" \
  -v ov_email="$OVERLANE_EMAIL" -v ov_password="$OVERLANE_PASSWORD" >"$TMP" 2>&1 <<'SQL' || { cat "$TMP"; exit 1; }
select set_config('app.org_name',  :'org_name',  false),
       set_config('app.org_short', :'org_short', false),
       set_config('app.slug',      :'slug',      false),
       set_config('app.kind',      :'kind',      false),
       set_config('app.email',     :'email',     false),
       set_config('app.full_name', :'full_name', false),
       set_config('app.password',  :'password',  false),
       set_config('app.ov_email',  :'ov_email',  false),
       set_config('app.ov_password', :'ov_password', false) \g /dev/null
create or replace function pg_temp.ensure_user(p_email text, p_password text, p_name text, out o_id uuid, out o_new boolean)
language plpgsql as $$
begin
  select id into o_id from auth.users where email = p_email;
  o_new := o_id is null;
  if o_new then
    o_id := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', o_id, 'authenticated', 'authenticated', p_email,
      crypt(p_password, gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('full_name', p_name),
      now(), now(), '', '', '', '');
    insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), o_id, o_id,
      jsonb_build_object('sub', o_id, 'email', p_email, 'email_verified', true, 'phone_verified', false),
      'email', now(), now(), now());
  end if;
  insert into public.profiles (id, email, full_name) values (o_id, p_email, p_name)
  on conflict (id) do update set full_name = case when public.profiles.full_name = '' then excluded.full_name else public.profiles.full_name end;
end $$;
do $$
declare
  v_user uuid; v_new boolean; v_ov uuid; v_ov_new boolean; v_org uuid;
begin
  select o_id, o_new into v_user, v_new from pg_temp.ensure_user(current_setting('app.email'), current_setting('app.password'), current_setting('app.full_name'));
  select o_id, o_new into v_ov, v_ov_new from pg_temp.ensure_user(current_setting('app.ov_email'), current_setting('app.ov_password'), 'Overlane (compte technique)');

  select id into v_org from public.organizations where slug = current_setting('app.slug');
  if v_org is null then
    insert into public.organizations (name, slug, short_name, kind)
    values (current_setting('app.org_name'), current_setting('app.slug'), current_setting('app.org_short'), current_setting('app.kind')::public.org_kind)
    returning id into v_org;
  end if;
  perform public.seed_org_defaults(v_org);

  insert into public.memberships (user_id, org_id, role) values (v_user, v_org, 'admin') on conflict (user_id, org_id) do nothing;
  insert into public.memberships (user_id, org_id, role) values (v_ov, v_org, 'overlane') on conflict (user_id, org_id) do nothing;

  raise notice 'RESULT user=% org=% new_user=% new_ov=%', v_user, v_org, v_new, v_ov_new;
end $$;
SQL
grep -q "RESULT" "$TMP" || { cat "$TMP"; exit 1; }
NEW_USER=$(sed -nE 's/.*new_user=(t|f).*/\1/p' "$TMP")
NEW_OV=$(sed -nE 's/.*new_ov=(t|f).*/\1/p' "$TMP")
ORG_ID=$(sed -nE 's/.* org=([0-9a-f-]+).*/\1/p' "$TMP")
ANON_KEY="$(grep -E '^ANON_KEY=' .env | cut -d= -f2- || true)"
DOMAIN="$(grep -E '^PUBLIC_HOST=' .env | cut -d= -f2- || true)"; DOMAIN="${DOMAIN:-buildflow.vibecodestudio.io}"

umask 077
{
  echo "BuildFlow — accès de l'entreprise ${ORG_NAME} (${SLUG}) — généré le $(date +%F)"
  echo "URL de l'application : https://${DOMAIN}/login"
  echo
  if [[ "$NEW_USER" == "t" ]]; then
    echo "Administrateur : ${EMAIL}"
    echo "Mot de passe   : ${PASSWORD}   (à changer après la première connexion)"
  else
    echo "Administrateur : ${EMAIL} (compte existant, mot de passe inchangé)"
  fi
  echo
  echo "Compte technique Overlane (rôle overlane, lecture seule des vues overlane_* et loge_works) :"
  echo "  URL de l'API             : https://${DOMAIN}/api"
  echo "  Clé anon                 : ${ANON_KEY}"
  echo "  E-mail                   : ${OVERLANE_EMAIL}"
  if [[ "$NEW_OV" == "t" ]]; then echo "  Mot de passe             : ${OVERLANE_PASSWORD}"; else echo "  Mot de passe             : inchangé (compte existant)"; fi
  echo "  Identifiant d'entreprise : ${ORG_ID}   (remoteCompanyId du connecteur)"
  echo "À reporter dans Overlane → Modules et connecteurs → BuildFlow, puis supprimer ce fichier."
} > "$OUT"
echo "✅ Terminé. Accès écrits dans ${OUT} (root seulement)."
