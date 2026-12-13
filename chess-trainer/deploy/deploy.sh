#!/usr/bin/env bash
# Usage: ./deploy/deploy.sh root@136.148.211.210
# Copies the site to the VPS and serves it with nginx on port 80 (Debian/Ubuntu).
set -euo pipefail
HOST="${1:?usage: deploy.sh user@host}"
HERE="$(cd "$(dirname "$0")/.." && pwd)"
ssh "$HOST" 'command -v nginx >/dev/null || (apt-get update && apt-get install -y nginx rsync); mkdir -p /var/www/spark-chess'
rsync -az --delete --exclude deploy --exclude tools --exclude README.md --exclude '.git' "$HERE"/ "$HOST":/var/www/spark-chess/
scp "$HERE/deploy/nginx.conf" "$HOST":/etc/nginx/sites-available/spark-chess
ssh "$HOST" 'ln -sf /etc/nginx/sites-available/spark-chess /etc/nginx/sites-enabled/spark-chess; rm -f /etc/nginx/sites-enabled/default; nginx -t && systemctl enable --now nginx && systemctl reload nginx'
echo "Done. Open http://${HOST#*@}/"
