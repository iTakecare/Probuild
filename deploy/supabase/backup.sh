#!/bin/bash
# ============================================================
#  Sauvegarde quotidienne de BuildFlow : base, fichiers déposés, configuration.
#  Cron : 45 3 * * * /opt/buildflow-supabase/backup.sh >> /opt/backups/buildflow/backup.log 2>&1 # buildflow-backup
#  Restauration : docs/SAUVEGARDES.md du dépôt Overlane (même procédure que Loge)
# ============================================================
set -euo pipefail
umask 077
cd "$(dirname "$0")"

APP=buildflow
DB_CONTAINER=buildflow-db
DB_NAME=postgres
FILES_VOLUME=buildflow-supabase_storage
DIR=/opt/backups/buildflow
KEEP_DB_DAYS=30
KEEP_FILES_DAYS=14

STAMP=$(date +%Y-%m-%d_%H-%M-%S)
trap 'echo "ECHEC sauvegarde $APP $(date "+%F %T") (ligne $LINENO)"; find /opt/backups/buildflow -maxdepth 1 -name "*.part" -delete' ERR
mkdir -p "$DIR"
chmod 700 "$DIR"

PGPW=$(grep -E '^POSTGRES_PASSWORD=' .env | cut -d= -f2-)
dump() { docker exec -e PGPASSWORD="$PGPW" "$DB_CONTAINER" "$@"; }

# 1. Base : un fichier n'est gardé que s'il se termine par la marque de fin de pg_dump.
DB_OUT="$DIR/${APP}_db_${STAMP}.sql.gz"
dump pg_dump -h 127.0.0.1 -U supabase_admin -d "$DB_NAME" | gzip > "$DB_OUT.part"
gzip -dc "$DB_OUT.part" | tail -n 5 | grep -q "PostgreSQL database dump complete"
mv "$DB_OUT.part" "$DB_OUT"

# Rôles et mots de passe des rôles : absents de pg_dump.
ROLES_OUT="$DIR/${APP}_roles_${STAMP}.sql.gz"
dump pg_dumpall -h 127.0.0.1 -U supabase_admin --globals-only | gzip > "$ROLES_OUT.part"
mv "$ROLES_OUT.part" "$ROLES_OUT"

# 2. Fichiers déposés. tar rend 1 quand un fichier change pendant la lecture : l'archive reste valable.
FILES_OUT="$DIR/${APP}_fichiers_${STAMP}.tar.gz"
SRC=$(docker volume inspect "$FILES_VOLUME" --format '{{.Mountpoint}}')
tar -C "$SRC" -czf "$FILES_OUT.part" . || [ $? -eq 1 ]
gzip -t "$FILES_OUT.part"
mv "$FILES_OUT.part" "$FILES_OUT"

# 3. Configuration et clé de chiffrement du coffre, sans lesquelles une base restaurée ne redémarre pas à l'identique.
CONF_OUT="$DIR/${APP}_config_${STAMP}.tar.gz"
TMP=$(mktemp -d /tmp/buildflow-backup.XXXXXX)
cp .env docker-compose.yml kong.yml "$TMP/"
docker exec "$DB_CONTAINER" cat /etc/postgresql-custom/pgsodium_root.key > "$TMP/pgsodium_root.key"
tar -C "$TMP" -czf "$CONF_OUT" .
find "$TMP" -type f -delete && rmdir "$TMP"

# 4. Rotation
find "$DIR" -name "${APP}_db_*.sql.gz" -mtime +$KEEP_DB_DAYS -delete
find "$DIR" -name "${APP}_roles_*.sql.gz" -mtime +$KEEP_DB_DAYS -delete
find "$DIR" -name "${APP}_config_*.tar.gz" -mtime +$KEEP_DB_DAYS -delete
find "$DIR" -name "${APP}_fichiers_*.tar.gz" -mtime +$KEEP_FILES_DAYS -delete

echo "OK sauvegarde $APP $(date '+%F %T') : base $(du -h "$DB_OUT" | cut -f1), fichiers $(du -h "$FILES_OUT" | cut -f1)"
