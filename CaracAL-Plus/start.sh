#!/bin/sh
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1 || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) < 22 ? 1 : 0)'; then
  echo "CaracAL+ needs Node.js 22 or newer: https://nodejs.org/"
  exit 1
fi
if [ ! -d vendor/caracAL/node_modules/jsdom ]; then
  echo "Installing the packages. This happens once."
  (cd vendor/caracAL && npm ci --omit=dev --no-audit --no-fund) || exit 1
fi
exec node scripts/launcher.js "$@"
