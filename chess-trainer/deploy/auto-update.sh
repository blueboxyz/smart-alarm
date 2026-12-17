#!/bin/bash
# Pulls the latest Spark Chess from GitHub and deploys it if something changed. Run by cron every 5 minutes.
set -e
REPO=https://github.com/blueboxyz/smart-alarm
BRANCH=claude/fervent-brown-sa6my0
WEB=/var/www/spark-chess
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
git clone -q --depth 1 -b "$BRANCH" "$REPO" "$TMP/r"
NEW=$(git -C "$TMP/r" rev-parse --short HEAD)
OLD=$(sed -n 's/.*"v":"\([^"]*\)".*/\1/p' "$WEB/version.json" 2>/dev/null || true)
[ "$NEW" = "$OLD" ] && exit 0
cp -r "$TMP/r/chess-trainer/." "$WEB/"
cp "$TMP/r/chess-trainer/deploy/nginx.conf" /etc/nginx/sites-available/spark-chess
nginx -t && systemctl reload nginx
echo "{\"v\":\"$NEW\"}" > "$WEB/version.json"
echo "$(date) deployed $NEW"
