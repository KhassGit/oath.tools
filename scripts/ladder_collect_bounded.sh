#!/usr/bin/env bash
# The Actions job uses a fresh staging directory. Never offer an old index as
# evidence of a successful primary collection.
set -eu
staging=$1
league=$2
budget=$3
primary="$staging/ladder-primary.json"
partial="$staging/ladder-sim-checkpoint.json"
rm -f -- "$primary" "$partial"
status=0
timeout --kill-after=5 "$budget" python3 -u scripts/ladder_collect.py \
  "$staging" "$league" --checkpoint || status=$?
if (( status == 0 )); then
  exit 0
fi
if (( status == 124 || status == 137 )) && [[ -s "$primary" ]]; then
  if [[ -s "$partial" ]]; then
    echo "::warning::Optional simulation exceeded the budget for $league; publishing completed simulation batches only"
    mv -f -- "$partial" "$staging/ladder.json"
  else
    echo "::warning::Optional simulation exceeded the budget for $league; publishing its completed primary ranking"
    mv -f -- "$primary" "$staging/ladder.json"
  fi
  exit 0
fi
exit "$status"
