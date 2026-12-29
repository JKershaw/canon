#!/bin/bash
# Puts the package together that people install, with the demo as its example, and tries it: `bash docs/package.sh FOLDER`.
set -euo pipefail
cd "$(dirname "$0")/.."; TO=${1:?name a folder}; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
export CANON_HOME="$T/home" CANON_NO_BROWSER=1
node made/app/canon.js share "$T/demo" < /dev/null
node made/app/pack.js "$TO" "$T/demo"
cp README.md CHANGES.md "$TO/"
WANT=$(node -p "require(require('path').resolve(process.argv[1], 'package.json')).version" "$TO")
(cd "$TO" && npm pack --silent --pack-destination "$T" > /dev/null)
npm install --silent --no-audit --no-fund --prefix "$T/there" "$T"/*.tgz
"$T/there/node_modules/.bin/canon" --version | tee "$T/said"
grep -qF "$WANT" "$T/said" || { echo "The installed Canon doesn't say that it is $WANT."; exit 1; }
