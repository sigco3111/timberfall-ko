#!/usr/bin/env bash
# Every stepped check of the bridge against a served build: stills, the 20 s stand, and each way
# of bringing it down three times.   scripts/bridge-all.sh <url> <out folder>
set -u
URL="${1:-http://127.0.0.1:5372/}"
OUT="${2:-shots/bridge}"
cd "$(dirname "$0")/.."
node scripts/bridge.mjs look --url "$URL" --out "$OUT" 2>&1 | tail -2
node scripts/bridge.mjs stand --url "$URL" --out "$OUT" 2>&1 | tail -2
for way in keystone abutment deck; do
  for run in 1 2 3; do
    node scripts/bridge.mjs "$way" "$run" --url "$URL" --out "$OUT/runs" 2>&1 | tail -2
  done
done
echo ALL DONE
