#!/bin/bash
# Exécuté sur le VPS : met à jour le code (si un remote git existe) puis reconstruit et relance le frontend.
set -e
cd /opt/buildflow-v2
if [ -d .git ]; then
  # Un dépôt que git refuse (propriétaire du dossier changé, par exemple) doit arrêter le déploiement :
  # sinon on reconstruit l'ancien code et le déploiement s'annonce réussi.
  if ! git remote get-url origin >/dev/null; then
    echo "❌ git refuse /opt/buildflow-v2 : le code ne peut pas être mis à jour. Corriger avant de redéployer (chown -R root:root /opt/buildflow-v2)."
    exit 1
  fi
  git pull --ff-only origin main
fi
C="docker compose -p buildflow-v2 -f deploy/docker-compose.yml"
MAIN=buildflow-frontend
NEXT=buildflow-frontend-next

# Attend qu'un conteneur soit « healthy » (60 s au plus) : c'est à ce moment que Traefik commence à lui envoyer du trafic.
wait_healthy() {
  for _ in $(seq 1 60); do
    [ "$(docker inspect -f '{{.State.Health.Status}}' "$1" 2>/dev/null)" = "healthy" ] && return 0
    sleep 1
  done
  return 1
}

# Sort un conteneur de Traefik sans l'arrêter : il devient « unhealthy », Traefik cesse de lui envoyer du trafic,
# puis on laisse finir les requêtes en cours. Sans effet sur un conteneur d'avant ce mécanisme (on attend 15 s au plus).
drain() {
  docker exec "$1" touch /tmp/drain 2>/dev/null || return 0
  for _ in $(seq 1 15); do
    [ "$(docker inspect -f '{{.State.Health.Status}}' "$1" 2>/dev/null)" = "unhealthy" ] && break
    sleep 1
  done
  sleep 3
}

$C build --no-cache frontend

# Déploiement sans coupure : une doublure de la nouvelle version prend le trafic avant que l'on remplace le conteneur
# principal. Sans elle, le site répondait 404 le temps que le nouveau conteneur démarre.
if [ -n "$(docker ps -q -f "name=^${MAIN}$")" ]; then
  $C --profile swap rm -sf frontend-next >/dev/null 2>&1 || true
  $C --profile swap up -d --no-build --no-deps frontend-next
  if ! wait_healthy "$NEXT"; then
    # La nouvelle version ne démarre pas : on la retire, l'ancienne continue de servir le site.
    echo "❌ La nouvelle version ne répond pas ; l'ancienne reste en ligne."
    docker logs --tail 20 "$NEXT" 2>&1 || true
    $C --profile swap rm -sf frontend-next
    exit 1
  fi
  sleep 3 # le temps que Traefik prenne la doublure en compte
  drain "$MAIN"
fi

$C up -d --no-build frontend
if ! wait_healthy "$MAIN"; then
  echo "❌ Le conteneur principal ne répond pas ; la doublure reste en ligne pour servir le site."
  docker logs --tail 20 "$MAIN" 2>&1 || true
  exit 1
fi
sleep 3
if [ -n "$(docker ps -q -f "name=^${NEXT}$")" ]; then drain "$NEXT"; fi
$C --profile swap rm -sf frontend-next
$C ps
