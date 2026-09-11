#!/bin/bash
set -Eeuo pipefail

PROJECT="/var/www/projects/landsky"
DOCROOT="/home/aistreetlight/public_html"
BRANCH="main"

echo "========================================"
echo " LANDSKY DEPLOY"
echo "========================================"

cd "$PROJECT"

echo "===== GIT ====="
git fetch origin
git checkout "$BRANCH"
git reset --hard "origin/$BRANCH"

echo "Commit: $(git rev-parse --short HEAD)"

echo "===== BACKEND ====="
cd "$PROJECT/backend-installer"
npm ci --omit=dev --no-audit --no-fund

echo "===== FRONTEND ====="
cd "$PROJECT/frontend"
npm install --no-audit --no-fund

if grep -q '^VITE_SERVER_IP=' .env.production 2>/dev/null; then
    sed -i 's|^VITE_SERVER_IP=.*|VITE_SERVER_IP=https://ai-streetlight.com|g' .env.production
else
    echo 'VITE_SERVER_IP=https://ai-streetlight.com' >> .env.production
fi

rm -rf dist node_modules/.vite
npm run build

test -f "$PROJECT/frontend/dist/index.html"

echo "===== PUBLISH ====="
find "$DOCROOT" -mindepth 1 -maxdepth 1 \
    ! -name '.htaccess' \
    ! -name '.well-known' \
    -exec rm -rf {} +

cp -a "$PROJECT/frontend/dist/." "$DOCROOT/"
chown -R aistreetlight:aistreetlight "$DOCROOT"

test -f "$DOCROOT/index.html"

echo "===== BACKEND RESTART ====="
systemctl restart landsky-backend.service
sleep 3

systemctl is-active --quiet landsky-backend.service

echo "========================================"
echo " DEPLOYMENT SUCCESS"
echo "========================================"
echo "Commit: $(git rev-parse --short HEAD)"
echo "URL: https://ai-streetlight.com"
