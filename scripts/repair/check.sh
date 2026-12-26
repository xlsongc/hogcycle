#!/usr/bin/env bash
# Is there anything to repair? One command for the daily session (ADR-0043).
#
#   exit 0  quiet
#   exit 1  something needs work, listed
#   exit 2  everything listed is already waiting for the owner
#
# Reads only the workflows' own issues: the repository is public, and an issue
# anyone can open must not be able to set a session to work.
set -euo pipefail

REPO="${HOGCYCLE_GH_REPO:-xlsongc/hogcycle}"
LOG="${HOGCYCLE_COLLECT_LOG:-$HOME/Library/Logs/hogcycle-collect.log}"
CLONE="${HOGCYCLE_COLLECTOR_HOME:-$HOME/.hogcycle-collector}"

work=0
waiting=0
found() { work=1; printf 'WORK     %s\n' "$*"; }

for label in stale-series ack-lapsing; do
  while IFS=$'\t' read -r number title; do
    [[ -n "$number" ]] || continue
    issue="$(gh issue view "$number" --repo "$REPO" --json body,comments)"
    # What the issue says is failing, as the workflow scripts write it.
    state="$(jq -r .body <<<"$issue" | tr -d '\r' |
      sed -nE 's/^<!-- (failing|lapsing): (.*) -->$/\2/p' | head -1)"
    marker="<!-- repair: asked: $state -->"
    if jq -e --arg m "$marker" \
      'any(.comments[]; .authorAssociation == "OWNER" and (.body | contains($m)))' \
      <<<"$issue" >/dev/null; then
      waiting=1
      printf 'WAITING  #%s %s\n' "$number" "$title"
    else
      found "#$number $title"
      printf '         marker: %s\n' "$marker"
    fi
  done < <(gh issue list --repo "$REPO" --app github-actions --label "$label" \
    --state open --json number,title --jq '.[] | [.number, .title] | @tsv')
done

# A failure that never reached the step that files the issue.
for workflow in collect ci deploy; do
  run="$(gh run list --repo "$REPO" --workflow "$workflow" --branch main --limit 1 \
    --status completed --json databaseId,conclusion,createdAt --jq '.[0]')"
  id="$(jq -r .databaseId <<<"$run")"
  if [[ "$(jq -r .conclusion <<<"$run")" == "failure" ]]; then
    steps="$(gh run view "$id" --repo "$REPO" --json jobs \
      --jq '[.jobs[].steps[] | select(.conclusion == "failure") | .name] | join(", ")')"
    # These two are what the issues above already report.
    rest="$(sed -E 's/(Run hogcycle collect[^,]*|Fail if any series[^,]*)(, )?//g' <<<"$steps")"
    if [[ -n "$rest" ]]; then
      found "$workflow run $id failed at: $rest"
    fi
  fi
  if [[ "$workflow" == collect ]] && jq -e \
    '(now - (.createdAt | fromdateiso8601)) > 36 * 3600' <<<"$run" >/dev/null; then
    found "no collect run on GitHub since $(jq -r .createdAt <<<"$run")"
  fi
done

# The collector's own record (data/runs, ADR-0028), not its log: a run by hand
# leaves one too. After a weekend asleep the scheduled run may be going now.
for _ in $(seq 40); do
  pgrep -qf "local-collector/collect.sh" || break
  sleep 15
done
newest="$(cat "$CLONE"/data/runs/cn/*.jsonl 2>/dev/null | tail -1)"
if [[ -z "$newest" ]]; then
  found "no local collector run on record in $CLONE; is it installed?"
elif jq -e '(now - (.finished[:19] + "Z" | fromdateiso8601)) > 48 * 3600' \
  <<<"$newest" >/dev/null; then
  found "no local collection since $(jq -r '.finished[:16]' <<<"$newest"); its log ends:" \
    "$(tail -1 "$LOG" 2>/dev/null || echo "no log at $LOG")"
fi
if [[ -d "$CLONE/.git" && -n "$(git -C "$CLONE" status --porcelain)" ]]; then
  found "the local collector's clone has uncommitted changes"
fi

if ((work)); then exit 1; fi
if ((waiting)); then exit 2; fi
echo "quiet"
