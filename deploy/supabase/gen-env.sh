#!/usr/bin/env bash
# Génère le fichier .env de la stack buildflow-supabase (secrets, JWT anon et service_role),
# puis le fichier d'environnement du frontend (/opt/buildflow-v2/deploy/.env : URL de l'API et clé publique).
# Idempotent : ne régénère aucun secret si .env existe déjà (le supprimer explicitement pour régénérer).
# Aucun secret n'est affiché.
set -euo pipefail
cd "$(dirname "$0")"

FRONT_ENV="${FRONT_ENV:-/opt/buildflow-v2/deploy/.env}"

if [[ ! -f .env ]]; then
  PUBLIC_HOST="${PUBLIC_HOST:-buildflow.vibecodestudio.io}"
  SITE_URL="https://${PUBLIC_HOST}"
  SUPABASE_URL="https://${PUBLIC_HOST}/api"

  rand() { openssl rand -hex "$1"; }
  b64url() { openssl base64 -A | tr '+/' '-_' | tr -d '='; }

  JWT_SECRET="$(rand 32)"
  POSTGRES_PASSWORD="$(rand 16)"

  # JWT HS256 : header.payload.signature, exp dans 10 ans
  make_jwt() {
    local role="$1" iat exp header payload sig
    iat=$(date +%s)
    exp=$((iat + 10 * 365 * 24 * 3600))
    header=$(printf '{"alg":"HS256","typ":"JWT"}' | b64url)
    payload=$(printf '{"role":"%s","iss":"supabase","iat":%s,"exp":%s}' "$role" "$iat" "$exp" | b64url)
    sig=$(printf '%s.%s' "$header" "$payload" | openssl dgst -sha256 -hmac "$JWT_SECRET" -binary | b64url)
    printf '%s.%s.%s' "$header" "$payload" "$sig"
  }

  ANON_KEY="$(make_jwt anon)"
  SERVICE_ROLE_KEY="$(make_jwt service_role)"

  umask 077
  cat > .env <<EOF
# buildflow-supabase — généré le $(date -u +%Y-%m-%dT%H:%M:%SZ). Ne pas versionner.
POSTGRES_DB=postgres
POSTGRES_PASSWORD=${POSTGRES_PASSWORD}
JWT_SECRET=${JWT_SECRET}
ANON_KEY=${ANON_KEY}
SERVICE_ROLE_KEY=${SERVICE_ROLE_KEY}
PUBLIC_HOST=${PUBLIC_HOST}
SITE_URL=${SITE_URL}
SUPABASE_URL=${SUPABASE_URL}
DISABLE_SIGNUP=true
MAILER_AUTOCONFIRM=true
# E-mails (Resend) : à compléter pour activer liens magiques et invitations
SMTP_HOST=
SMTP_PORT=465
SMTP_USER=
SMTP_PASS=
SMTP_ADMIN_EMAIL=no-reply@buildflow.vibecodestudio.io
EOF
  chmod 600 .env
  echo "✅ .env généré (secrets non affichés)."
else
  echo ".env existe déjà : secrets conservés."
fi

# Environnement du frontend : uniquement des valeurs publiques (URL de l'API, clé anon embarquée dans le site).
if [[ -d "$(dirname "$FRONT_ENV")" ]]; then
  umask 077
  {
    echo "VITE_SUPABASE_URL=$(grep -E '^SUPABASE_URL=' .env | cut -d= -f2-)"
    echo "VITE_SUPABASE_PUBLISHABLE_KEY=$(grep -E '^ANON_KEY=' .env | cut -d= -f2-)"
    echo "BUILDFLOW_DOMAIN=$(grep -E '^PUBLIC_HOST=' .env | cut -d= -f2-)"
  } > "$FRONT_ENV"
  echo "✅ ${FRONT_ENV} à jour."
fi
