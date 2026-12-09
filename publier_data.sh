#!/bin/bash
# Publie des fichiers de données du robot sur la branche « data » : un seul commit, réécrit à chaque fois
# (l'historique de la branche principale ne grossit pas). Usage, depuis la racine du dépôt, après le
# checkout de la branche data dans ./data :  ./publier_data.sh players.json [gamelog.json ...]
set -e
cd data
tmp=$(mktemp -d)
for f in "$@"; do cp "$f" "$tmp/"; done
for i in 1 2 3 4; do
  git fetch -q origin data
  git reset -q --hard origin/data
  for f in "$@"; do cp "$tmp/$f" "$f"; done
  git add -A
  if git diff --cached --quiet; then echo "Rien à publier"; exit 0; fi
  git -c user.name=pool-bot -c user.email=pool-bot@users.noreply.github.com commit -q --amend -m "Données $(date -u +%Y-%m-%dT%H:%MZ)"
  if git push -q --force-with-lease=data:origin/data origin HEAD:data; then echo "Publié : $*"; exit 0; fi
  sleep 5
done
exit 1
