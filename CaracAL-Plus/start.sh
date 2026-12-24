#!/bin/sh
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1 || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) < 22 ? 1 : 0)'; then
  echo "CaracAL+ needs Node.js 22 or newer: https://nodejs.org/"
  exit 1
fi
if ! node -e "const dir='./vendor/caracAL/';const deps=require(dir+'package.json').dependencies;for(const name of ['alpathfinder','typed-adventureland'])if(require(dir+'node_modules/'+name+'/package.json').version!==deps[name])process.exit(1);require.resolve(dir+'node_modules/jsdom')" 2>/dev/null; then
  echo "Installing or updating the packages."
  (cd vendor/caracAL && npm ci --omit=dev --no-audit --no-fund) || exit 1
fi
exec node scripts/launcher.js "$@"
