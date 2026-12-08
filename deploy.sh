#!/bin/bash
# deploy.sh — build glmps.upleb.uk and push dist/ to the server.
# Usage: ./deploy.sh
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
SERVER="upleb.uk"   # a Host alias in ~/.ssh/config: the user, port and key live there
REMOTE_PATH="/var/www/glmps.upleb.uk"

# Deploy only a clean main that matches origin/main. Every machine builds from
# its own checkout, so a box that has not pulled would quietly roll the site
# back to old code (it did, 2026-12: the Dec 7 source-dot change went missing).
# Ahead of origin also refuses: push first, so every box can see what is live.
echo "▸ checking the checkout…"
if [ -n "$(git status --porcelain)" ]; then
  echo "❌ uncommitted changes: commit or stash first"; exit 1
fi
branch=$(git rev-parse --abbrev-ref HEAD)
[ "$branch" = main ] || { echo "❌ on '$branch', not main"; exit 1; }
git fetch -q origin
here=$(git rev-parse HEAD); there=$(git rev-parse origin/main)
if [ "$here" != "$there" ]; then
  echo "❌ HEAD ${here:0:7} is not origin/main ${there:0:7}: pull (or push) first"; exit 1
fi

echo "▸ building ${here:0:7}…"
if [ ! -d node_modules ]; then npm ci --silent; fi
rm -rf dist
npm run build
[ -f dist/index.html ] || { echo "❌ dist/index.html missing"; exit 1; }

# The webroot belongs to the deploy user: no root, no sudo, no chown. nginx
# only reads, so force world-readable modes rather than copying local ones.
# --chmod needs real rsync (Homebrew's on macOS), not the openrsync it ships.
echo "▸ rsync → $SERVER:$REMOTE_PATH"
rsync -rlptvz --delete --chmod=D755,F644 --exclude='.DS_Store' dist/ "$SERVER:$REMOTE_PATH/"

# The exit code is not proof: check what the server actually serves.
want=$(grep -o 'assets/index-[^"]*\.js' dist/index.html | head -1)
if curl -fsS -m 15 "https://glmps.upleb.uk/" | grep -q "$want"; then
  echo "✓ live at https://glmps.upleb.uk (${here:0:7}, $want)"
else
  echo "❌ https://glmps.upleb.uk is not serving this build ($want)"; exit 1
fi
echo
echo "If /r/<naddr> 404s, the vhost has lost its SPA fallback; the copy to"
echo "install (as root, on the server) is nginx-glmps.upleb.uk.conf."
