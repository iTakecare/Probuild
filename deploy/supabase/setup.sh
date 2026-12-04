#!/usr/bin/env bash
# Installation / mise à jour de la stack buildflow-supabase sur le VPS. Idempotent.
#   bash setup.sh            : démarre la stack, applique les migrations manquantes
#   bash setup.sh --seed     : idem, puis charge l'entreprise de démonstration (seed.sql, rejouable)
# Chaque migration est appliquée dans une transaction : une migration en erreur ne laisse rien derrière elle.
set -euo pipefail
cd "$(dirname "$0")"

[[ -f .env ]] || { echo "Pas de .env : lancez d'abord bash gen-env.sh"; exit 1; }
COMPOSE="docker compose -p buildflow-supabase -f docker-compose.yml"
POSTGRES_DB="$(grep -E '^POSTGRES_DB=' .env | cut -d= -f2-)"
POSTGRES_PASSWORD="$(grep -E '^POSTGRES_PASSWORD=' .env | cut -d= -f2-)"

psql_exec()  { docker exec -i -e PGPASSWORD="$POSTGRES_PASSWORD" buildflow-db psql -h 127.0.0.1 -U supabase_admin -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 "$@"; }
psql_query() { docker exec -e PGPASSWORD="$POSTGRES_PASSWORD" buildflow-db psql -h 127.0.0.1 -U supabase_admin -d "$POSTGRES_DB" -tAc "$1" 2>/dev/null; }

echo "▶ 1/6 — Démarrage de la base…"
$COMPOSE up -d db
for i in $(seq 1 60); do
  docker exec buildflow-db pg_isready -h 127.0.0.1 -U supabase_admin -d "$POSTGRES_DB" >/dev/null 2>&1 && { echo "  db prête (${i}x)"; break; }
  sleep 2
done

echo "▶ 2/6 — Mots de passe des rôles de service (l'image ne les prend pas de POSTGRES_PASSWORD)…"
for i in $(seq 1 30); do
  psql_query "select 1" | grep -q 1 && break
  sleep 2
done
psql_exec -q <<SQL
alter role supabase_auth_admin with password '${POSTGRES_PASSWORD}';
alter role supabase_storage_admin with password '${POSTGRES_PASSWORD}';
alter role authenticator with password '${POSTGRES_PASSWORD}';
SQL

echo "▶ 3/6 — Démarrage des comptes et des fichiers (GoTrue crée auth, Storage crée storage)…"
$COMPOSE up -d auth rest storage
for i in $(seq 1 60); do
  psql_query "select to_regclass('auth.users')" | grep -q users && { echo "  auth.users présent (${i}x)"; break; }
  sleep 2
done
for i in $(seq 1 60); do
  psql_query "select 1 from information_schema.columns where table_schema='storage' and table_name='objects' and column_name='user_metadata'" | grep -q 1 && { echo "  storage.objects présent (${i}x)"; break; }
  sleep 2
done

echo "▶ 4/6 — Migrations (journal public.schema_migrations)…"
psql_exec -q <<'SQL'
create table if not exists public.schema_migrations (
  version    text primary key,
  applied_at timestamptz not null default now()
);
SQL
for f in migrations/*.sql; do
  v="$(basename "$f" .sql)"
  if psql_query "select 1 from public.schema_migrations where version = '$v'" | grep -q 1; then
    echo "  = $v (déjà appliquée)"
  else
    echo "  + $v"
    psql_exec -q -1 < "$f"
    psql_query "insert into public.schema_migrations(version) values ('$v')" >/dev/null
  fi
done

echo "▶ 4b — Droits des rôles API (les migrations tournent en supabase_admin, hors privilèges par défaut)…"
psql_exec -q <<'SQL'
grant usage on schema public to anon, authenticated, service_role;
grant all privileges on all tables in schema public to authenticated, service_role;
grant all privileges on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;
alter default privileges for role supabase_admin in schema public grant all on tables to authenticated, service_role;
alter default privileges for role supabase_admin in schema public grant all on sequences to authenticated, service_role;
alter default privileges for role supabase_admin in schema public grant execute on functions to authenticated, service_role;
-- Aucune table n'est lisible sans compte : les personnes sans compte passent par des fonctions à jeton (public.token_*),
-- seules fonctions ouvertes au rôle anon (droits rejoués ici à chaque installation).
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from anon, public;
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'token\_%' loop
    execute format('grant execute on function %s to anon', r.sig);
  end loop;
end $$;
-- Fonctions internes (commentaire commençant par « [interne] ») : appelées par des vues, des triggers ou d'autres
-- fonctions, jamais directement par l'API. service_role garde le droit.
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and coalesce(obj_description(p.oid, 'pg_proc'), '') like '[interne]%' loop
    execute format('revoke execute on function %s from authenticated, anon, public', r.sig);
  end loop;
end $$;
-- Le journal des migrations est en lecture seule pour les clients ; RLS fait le reste sur les tables métier.
revoke insert, update, delete, truncate on public.schema_migrations from authenticated;
notify pgrst, 'reload schema';
SQL

if [[ "${1:-}" == "--seed" ]]; then
  echo "▶ 4c — Entreprise de démonstration (seed.sql)…"
  psql_exec -q -1 < seed.sql
fi

echo "▶ 5/6 — Démarrage des autres services (meta, studio, kong)…"
$COMPOSE up -d
# Le service vocal lit son code au démarrage : il est relancé pour prendre la version envoyée.
docker restart buildflow-voice >/dev/null 2>&1 || true
# La passerelle garde le kong.yml vu à son démarrage (fichier monté) : elle n'est relancée que s'il a changé.
if [[ "$(docker exec buildflow-kong md5sum /home/kong/temp.yml 2>/dev/null | cut -d' ' -f1)" != "$(md5sum kong.yml | cut -d' ' -f1)" ]]; then
  echo "  kong.yml a changé : contrôle, puis relance de la passerelle…"
  # Un kong.yml invalide ferait redémarrer la passerelle en boucle : il est contrôlé dans un conteneur jetable d'abord.
  docker run --rm -e KONG_DATABASE=off -v "$PWD/kong.yml:/tmp/kong-candidat.yml:ro" kong:3.8 kong config parse /tmp/kong-candidat.yml >/dev/null \
    || { echo "❌ kong.yml invalide : passerelle laissée telle quelle."; exit 1; }
  docker restart buildflow-kong >/dev/null
  for i in $(seq 1 30); do
    docker exec buildflow-kong kong health >/dev/null 2>&1 && break
    sleep 2
  done
fi
# Conteneurs recréés avec de nouvelles adresses : la passerelle doit les relire (sinon 502).
docker exec buildflow-kong kong reload >/dev/null 2>&1 || true

echo "▶ 6/6 — État"
$COMPOSE ps --format "{{.Name}}  {{.Status}}"
echo "✅ buildflow-supabase prêt."
