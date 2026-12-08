#!/usr/bin/env bash
# The Actions job uses a fresh staging directory. Never offer an old index as
# evidence of a successful primary collection.
set -eu
staging=$1
league=$2
budget=$3
primary="$staging/ladder-primary.json"
rm -f -- "$primary"
status=0
timeout --kill-after=5 "$budget" python3 -u scripts/ladder_collect.py \
  "$staging" "$league" --checkpoint || status=$?
if (( status == 0 )); then
  exit 0
fi
if (( status == 124 || status == 137 )) && [[ -s "$primary" ]]; then
  echo "::warning::Optional simulation exceeded the budget for $league; publishing its completed primary ranking"
  mv -f -- "$primary" "$staging/ladder.json"
  exit 0
fi
exit "$status"
