#!/usr/bin/env bash
# Donne un accès personnel à une entreprise de démonstration (seed.sql), avec son propre identifiant. Idempotent.
#
#   EMAIL="prospect@societe.be" FULL_NAME="Prénom Nom" bash create-demo-access.sh
#   EMAIL="prospect@societe.be" REVOKE=1 bash create-demo-access.sh      # retire l'accès (supprime le compte)
#
# Variables facultatives : ORG_SLUG (demo par défaut ; demo-dubois pour le sous-traitant de démonstration),
# ROLE (admin par défaut ; works_manager, site_manager, accountant, worker, overlane), PASSWORD (généré sinon).
# Le mot de passe n'est pas affiché : il est écrit dans /root/buildflow-demo-<email>-acces.txt (root seulement).
# Les prospects partagent les mêmes données : `bash deploy/push-supabase.sh --seed` recharge ce qui manque.
set -euo pipefail
cd "$(dirname "$0")"
[[ -f .env ]] || { echo "Pas de .env : la stack n'est pas installée ici."; exit 1; }
: "${EMAIL:?EMAIL manquant}"
EMAIL="$(echo "$EMAIL" | tr '[:upper:]' '[:lower:]' | xargs)"
ORG_SLUG="${ORG_SLUG:-demo}"
ROLE="${ROLE:-admin}"
PASSWORD="${PASSWORD:-$(openssl rand -base64 24 | tr -d '/+=' | cut -c1-16)}"
OUT="/root/buildflow-demo-$(echo "$EMAIL" | sed -E 's/[^a-z0-9]+/-/g')-acces.txt"
POSTGRES_DB="$(grep -E '^POSTGRES_DB=' .env | cut -d= -f2-)"
POSTGRES_PASSWORD="$(grep -E '^POSTGRES_PASSWORD=' .env | cut -d= -f2-)"
psql_exec() { docker exec -i -e PGPASSWORD="$POSTGRES_PASSWORD" buildflow-db psql -h 127.0.0.1 -U supabase_admin -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -q "$@"; }

if [[ "${REVOKE:-0}" == "1" ]]; then
  echo "▶ Retrait de l'accès de ${EMAIL}…"
  psql_exec -v email="$EMAIL" <<'SQL'
delete from auth.users where email = :'email' and coalesce((raw_user_meta_data->>'demo')::boolean, false);
SQL
  [[ -f "$OUT" ]] && unlink "$OUT"
  echo "✅ Accès retiré."
  exit 0
fi

: "${FULL_NAME:?FULL_NAME manquant}"
echo "▶ Accès de démonstration pour ${EMAIL} (${ROLE} de « ${ORG_SLUG} »)…"
TMP="$(mktemp)"; trap 'rm -f -- "${TMP:?}"' EXIT
psql_exec -v slug="$ORG_SLUG" -v role="$ROLE" -v email="$EMAIL" -v full_name="$FULL_NAME" -v password="$PASSWORD" >"$TMP" 2>&1 <<'SQL' || { cat "$TMP"; exit 1; }
select set_config('app.slug',      :'slug',      false),
       set_config('app.role',      :'role',      false),
       set_config('app.email',     :'email',     false),
       set_config('app.full_name', :'full_name', false),
       set_config('app.password',  :'password',  false) \g /dev/null
do $$
declare
  v_email text := current_setting('app.email');
  v_user  uuid;
  v_org   uuid;
  v_new   boolean := false;
begin
  select id into v_org from public.organizations where slug = current_setting('app.slug') and is_demo;
  if v_org is null then
    raise exception 'Entreprise de démonstration « % » absente : charger le jeu de démonstration (push-supabase.sh --seed).', current_setting('app.slug');
  end if;
  select id into v_user from auth.users where email = v_email;
  if v_user is null then
    v_user := gen_random_uuid();
    v_new := true;
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', v_user, 'authenticated', 'authenticated', v_email,
      crypt(current_setting('app.password'), gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('full_name', current_setting('app.full_name'), 'demo', true),
      now(), now(), '', '', '', '');
    insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_user, v_user,
      jsonb_build_object('sub', v_user, 'email', v_email, 'email_verified', true, 'phone_verified', false),
      'email', now(), now(), now());
  end if;
  insert into public.profiles (id, email, full_name) values (v_user, v_email, current_setting('app.full_name'))
  on conflict (id) do update set full_name = case when public.profiles.full_name = '' then excluded.full_name else public.profiles.full_name end;
  insert into public.memberships (user_id, org_id, role) values (v_user, v_org, current_setting('app.role')::public.org_role)
  on conflict (user_id, org_id) do nothing;
  raise notice 'RESULT user=% org=% new_user=%', v_user, v_org, v_new;
end $$;
SQL
grep -q "RESULT" "$TMP" || { cat "$TMP"; exit 1; }
NEW_USER=$(sed -nE 's/.*new_user=(t|f).*/\1/p' "$TMP")
DOMAIN="$(grep -E '^PUBLIC_HOST=' .env | cut -d= -f2- || true)"; DOMAIN="${DOMAIN:-buildflow.vibecodestudio.io}"

if [[ "$NEW_USER" == "t" ]]; then
  umask 077
  cat > "$OUT" <<TXT
BuildFlow — accès de démonstration (entreprise fictive « ${ORG_SLUG} », données simulées)
URL          : https://${DOMAIN}/login
E-mail       : ${EMAIL}
Mot de passe : ${PASSWORD}
Rôle         : ${ROLE}
Cet accès peut être retiré à tout moment : EMAIL="${EMAIL}" REVOKE=1 bash create-demo-access.sh
TXT
  if [[ "$ROLE" == "overlane" ]]; then
    # Compte technique : ce qu'il faut reporter dans le connecteur d'Overlane (ou de Loge).
    ORG_ID=$(sed -nE 's/.*org=([0-9a-f-]{36}).*/\1/p' "$TMP")
    ANON_KEY="$(grep -E '^ANON_KEY=' .env | cut -d= -f2-)"
    cat >> "$OUT" <<TXT
URL de l'API             : https://${DOMAIN}/api
Clé anon                 : ${ANON_KEY}
Identifiant d'entreprise : ${ORG_ID}   (remoteCompanyId du connecteur)
Vues lisibles            : overlane_companies, overlane_kpis, overlane_alerts, overlane_tasks, overlane_contacts, loge_works
TXT
  fi
  echo "✅ Accès créé. Identifiants dans ${OUT} (root seulement)."
else
  echo "✅ Compte ${EMAIL} déjà existant : mot de passe inchangé, rattaché comme ${ROLE} de « ${ORG_SLUG} »."
fi
