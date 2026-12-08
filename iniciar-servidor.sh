#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
[ -d node_modules ] || npm ci
npm run build
npm run migrate:local
node scripts/preparar-catalogo.cjs
node scripts/preparar-cuenta-local.cjs
node scripts/iniciar-local.cjs
