#!/bin/sh
set -eu
cd "$(dirname "$0")"
. ./tools.sh
export npm_config_offline=true
case "${1:-fast}" in fast|full) ;; *) exit 2;; esac
node_modules/.bin/tsc --noEmit
node scripts/build.mjs
npx hardhat test --no-compile
if [ "${1:-fast}" = full ]; then
  node scripts/recovery.mjs
  node scripts/browser.mjs
fi
