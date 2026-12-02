#!/usr/bin/env bash
# Active l'envoi d'e-mails de BuildFlow par Resend :
#   - la clé va dans le coffre de la base (secret « resend_api_key ») : c'est elle que lit la fonction send_email ;
#   - le serveur d'authentification reçoit le SMTP de Resend : le « lien de connexion par e-mail » fonctionne.
# À lancer sur le VPS, dans /opt/buildflow-supabase. Idempotent, rien n'est affiché de la clé.
#
#   bash configure-email.sh
#
# D'où vient la clé, dans l'ordre : RESEND_API_KEY du .env d'ici ; sinon le coffre d'Overlane sur le même serveur
# (Administration → API et connexions) ; sinon elle est demandée au clavier (ssh -t).
# Expéditeur : EMAIL_FROM_ADDRESS (défaut no-reply@overlane.pro, seul domaine validé chez Resend à ce jour).
# Pour envoyer depuis un domaine BuildFlow : le valider chez Resend, puis relancer avec EMAIL_FROM_ADDRESS=…
set -euo pipefail
cd "$(dirname "$0")"

[[ -f .env ]] || { echo "Pas de .env : la stack n'est pas installée ici."; exit 1; }
# Seules ces valeurs sont lues : exporter tout le .env ferait passer les anciens SMTP_* (vides) avant le fichier
# quand docker compose le relit, et le serveur d'authentification redémarrerait sans SMTP.
val() { grep -E "^$1=" .env | head -1 | cut -d= -f2- || true; }
POSTGRES_PASSWORD="$(val POSTGRES_PASSWORD)"; POSTGRES_DB="$(val POSTGRES_DB)"; RESEND_API_KEY="$(val RESEND_API_KEY)"
FROM_ADDR="${EMAIL_FROM_ADDRESS:-no-reply@overlane.pro}"
[[ "$FROM_ADDR" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+$ ]] || { echo "Adresse d'expéditeur invalide."; exit 1; }

KEY="${RESEND_API_KEY:-}"
if [[ -z "$KEY" ]] && docker inspect overlane-db >/dev/null 2>&1; then
  KEY="$(docker exec overlane-db psql -U postgres -d postgres -Atc "select decrypted_secret from vault.decrypted_secrets where name = 'platform:resend_api_key' limit 1" </dev/null 2>/dev/null || true)"
  [[ -n "$KEY" ]] && echo "Clé reprise du coffre d'Overlane."
fi
if [[ -z "$KEY" ]]; then
  read -r -s -p "Clé API Resend (re_…) : " KEY; echo
fi
[[ "$KEY" =~ ^re_[A-Za-z0-9_]+$ ]] || { echo "Clé inattendue : une clé Resend commence par « re_ ». Rien n'a été modifié."; exit 1; }

# 1. Coffre de la base. Le SQL passe par l'entrée standard : la clé n'apparaît ni dans la liste des processus ni à l'écran.
docker exec -i -e PGPASSWORD="$POSTGRES_PASSWORD" buildflow-db psql -h 127.0.0.1 -U supabase_admin -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -q >/dev/null <<SQL
do \$\$
declare v_id uuid;
begin
  select id into v_id from vault.secrets where name = 'resend_api_key';
  if v_id is null then
    perform vault.create_secret('${KEY}', 'resend_api_key', 'Clé Resend de BuildFlow (envoi d''e-mails)');
  else
    perform vault.update_secret(v_id, '${KEY}');
  end if;
end \$\$;
alter database "${POSTGRES_DB}" set app.settings.email_from = '${FROM_ADDR}';
SQL

# 2. SMTP du serveur d'authentification.
TMP="$(mktemp)"; trap 'rm -f "$TMP"' EXIT
grep -v -E '^(SMTP_HOST|SMTP_PORT|SMTP_USER|SMTP_PASS|SMTP_ADMIN_EMAIL)=' .env > "$TMP" || true
{
  echo "SMTP_HOST=smtp.resend.com"
  echo "SMTP_PORT=465"
  echo "SMTP_USER=resend"
  echo "SMTP_PASS=${KEY}"
  echo "SMTP_ADMIN_EMAIL=${FROM_ADDR}"
} >> "$TMP"
cat "$TMP" > .env
chmod 600 .env
unset KEY
docker compose -p buildflow-supabase -f docker-compose.yml up -d auth rest >/dev/null
# Conteneurs recréés avec de nouvelles adresses : la passerelle doit les relire (sinon 502).
docker exec buildflow-kong kong reload >/dev/null
echo "✅ Envoi d'e-mails activé (Resend, expéditeur ${FROM_ADDR})."
echo "   Vérifier chez Resend que le domaine de l'expéditeur est validé, sinon les e-mails sont refusés."
