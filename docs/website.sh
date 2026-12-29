#!/bin/bash
# Puts Canon's website into a folder: `bash docs/website.sh FOLDER`. The demo is Canon itself, with its own description open.
set -euo pipefail
cd "$(dirname "$0")/.."; TO=${1:?name a folder}; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
mkdir -p "$TO"
CANON_HOME="$T/home" CANON_NO_BROWSER=1 node made/app/canon.js share "$TO/demo" < /dev/null
node canon/site.mjs made/website/index.html "$TO/index.html"
for one in made/website/*; do case $one in */NOTES.md|*/index.html) ;; *) cp -R "$one" "$TO/";; esac; done
cp -R docs/bakery "$TO/bakery"
