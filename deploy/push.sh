#!/bin/bash
# Déploiement direct depuis ce Mac, sans passer par GitHub : synchronise l'arbre de travail puis reconstruit sur le VPS.
set -e
cd "$(dirname "$0")/.."
# --no-owner --no-group : les fichiers restent à root sur le VPS. Envoyés avec le propriétaire du Mac, git refusait
# ensuite le dossier (« dubious ownership ») et le déploiement par GitHub reconstruisait un code périmé sans le dire.
rsync -az --delete --no-owner --no-group \
  --exclude node_modules --exclude dist --exclude .git \
  --exclude '*.tsbuildinfo' --exclude '.env*' --exclude deploy/.env --exclude .claude \
  -e "ssh -i ~/.ssh/id_vibecodestudio_deploy" ./ root@76.13.0.189:/opt/buildflow-v2/
ssh -i ~/.ssh/id_vibecodestudio_deploy root@76.13.0.189 "cd /opt/buildflow-v2 && bash deploy/deploy.sh"
