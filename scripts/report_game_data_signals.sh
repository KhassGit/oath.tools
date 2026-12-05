#!/usr/bin/env bash
# Keep signal creation and completion of the exact-build audit independent.
set -euo pipefail

: "${GH_REPO:?Set GH_REPO to the GitHub repository}"
signals=${1:?Supply a game monitor JSON artifact}
rows=$(jq -ce 'if type == "array" then .[] else error("Expected an array of signals") end' "$signals") || {
  # jq -e has no result for a valid empty array.
  if jq -e 'type == "array" and length == 0' "$signals" >/dev/null; then exit 0; fi
  exit 1
}
while IFS= read -r signal; do
  title=$(jq -er '.title' <<< "$signal")
  [[ "$title" =~ ^Broken\ Oath\ (data\ revision:\ build\ [0-9]+,\ [0-9]{8}T[0-9]{6}Z|developer\ announcement:\ [0-9]+)$ ]]
  # The unfiltered first page includes newly created issues before search has
  # indexed them. Search also finds older issues beyond that page.
  recent=$(gh issue list --state all --json number,title --limit 30)
  number=$(jq -r --arg title "$title" '[.[] | select(.title == $title)][0].number // empty' <<< "$recent")
  if [[ -z "$number" ]]; then
    older=$(gh issue list --state all --search "in:title \"$title\"" --json number,title --limit 30)
    number=$(jq -r --arg title "$title" '[.[] | select(.title == $title)][0].number // empty' <<< "$older")
  fi
  if [[ -z "$number" ]]; then
    body=$(jq -er '.body' <<< "$signal")
    number=$(gh api --method POST "repos/$GH_REPO/issues" -f title="$title" -f body="$body" --jq .number)
  fi
  [[ "$number" =~ ^[1-9][0-9]*$ ]]

  before=$(jq -r '.price_check_builds[0] // empty' <<< "$signal")
  after=$(jq -r '.price_check_builds[1] // empty' <<< "$signal")
  if [[ ! "$before" =~ ^[1-9][0-9]{0,5}$ || ! "$after" =~ ^[1-9][0-9]{0,5}$ || "$before" -ge "$after" ]]; then
    continue
  fi
  marker="<!-- price-check-archive-audit:v1:b${before}-b${after} -->"
  comments=$(gh api --paginate "repos/$GH_REPO/issues/$number/comments?per_page=100")
  completed=$(jq -r -s --arg marker "$marker" '
    if length > 0 and all(.[]; type == "array") then
      any(.[][]; .user.login == "github-actions[bot]" and
        (.body | strings | startswith($marker + "\n")))
    else
      error("Expected paginated issue comments")
    end' <<< "$comments")
  if [[ "$completed" == true ]]; then
    echo "Exact archive audit already attached to #$number"
    continue
  fi

  if audit=$(python3 scripts/pricecheck_catalog_diff.py "$before" "$after") && [[ -n "$audit" ]]; then
    gh api --method POST "repos/$GH_REPO/issues/$number/comments" -f "body=$marker"$'\n\n'"$audit" --silent
    echo "Attached exact archive audit to #$number"
  else
    printf '::warning::Exact archives b%s and b%s unavailable; retry the audit for #%s on the next run.\n' "$before" "$after" "$number"
  fi
done <<< "$rows"
