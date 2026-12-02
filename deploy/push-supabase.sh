#!/bin/bash
# Synchronise la stack Supabase auto-hébergée de BuildFlow (compose, migrations, seed) vers le VPS, puis l'installe.
#   bash deploy/push-supabase.sh          # migrations manquantes + redémarrage
#   bash deploy/push-supabase.sh --seed   # idem + entreprise de démonstration (rejouable, n'écrase rien)
# Avant un déploiement qui modifie le schéma d'une base qui contient des données réelles, lancer d'abord
# la sauvegarde : ssh … "bash /opt/buildflow-supabase/backup.sh".
set -e
cd "$(dirname "$0")/.."
HOST="root@76.13.0.189"
KEY="$HOME/.ssh/id_vibecodestudio_deploy"
DEST="/opt/buildflow-supabase"

ssh -i "$KEY" "$HOST" "mkdir -p $DEST /opt/buildflow-v2/deploy"
rsync -az -e "ssh -i $KEY" deploy/supabase/ "$HOST:$DEST/"
# La passerelle lit kong.yml sous un autre utilisateur : sans droit de lecture pour tous, elle redémarre en boucle.
ssh -i "$KEY" "$HOST" "chmod 644 $DEST/kong.yml"
rsync -az --delete -e "ssh -i $KEY" supabase/migrations/ "$HOST:$DEST/migrations/"
[ -f supabase/seed.sql ] && rsync -az -e "ssh -i $KEY" supabase/seed.sql "$HOST:$DEST/seed.sql"
ssh -i "$KEY" "$HOST" "cd $DEST && bash gen-env.sh && bash setup.sh ${1:-}"
