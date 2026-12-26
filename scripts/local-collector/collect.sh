#!/usr/bin/env bash
# Collect the sources that refuse datacenter addresses, from this machine.
#
# 农业农村部 answers GitHub's runners with 403 and 玄田 does not answer them
# at all, while both serve an ordinary connection (ADR-0022). Indicators
# marked `reach: cn` in config/sources.yaml are collected here; the GitHub run
# collects the rest and checks every series for staleness, so if this job
# stops, the stale-series issue says so within a cadence.
#
# Runs in its own clone, never in a working checkout: a collector that
# committed into someone's half-finished branch would be worse than none.
#
#   scripts/local-collector/collect.sh            # once, by hand
#   scripts/local-collector/install.sh            # daily, via launchd
set -euo pipefail

REPO="${HOGCYCLE_REPO:-https://github.com/xlsongc/hogcycle.git}"
HOME_DIR="${HOGCYCLE_COLLECTOR_HOME:-$HOME/.hogcycle-collector}"
PY="${HOGCYCLE_PYTHON:-python3}"
SELF="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"

log() { printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }

# A scheduled run often starts in a maintenance wake that lasts seconds: on
# 2026-10-20 the Mac went back to sleep six seconds in and the run finished
# eleven hours later, at the next real wake. Hold an assertion for the run's
# life. On power it keeps the machine awake; on battery with the lid shut
# macOS may still sleep, and the run finishes at the next wake, as before.
if [[ -z "${HOGCYCLE_AWAKE:-}" ]] && command -v caffeinate >/dev/null; then
  HOGCYCLE_AWAKE=1 exec caffeinate -is /bin/bash "$SELF" "$@"
fi

if ! "$PY" -c 'import sys; sys.exit(sys.version_info < (3, 11))' 2>/dev/null; then
  log "need Python 3.11 or later, got $("$PY" --version 2>&1 || echo "no $PY");" \
    "set HOGCYCLE_PYTHON or rerun install.sh from a shell that has one"
  exit 2
fi

# launchd runs a missed job at the next wake, and that is often a dark wake
# with no network yet: the first scheduled run died on "Could not resolve
# host: github.com" with the lid closed. Wait for the network rather than lose
# the day; a machine that never comes online is what the heartbeat is for
# (ADR-0023).
TRIES=40
for attempt in $(seq 1 "$TRIES"); do
  if git ls-remote --quiet "$REPO" HEAD >/dev/null 2>&1; then
    break
  fi
  if [[ $attempt -eq $TRIES ]]; then
    log "cannot reach $REPO after $TRIES tries; giving up until the next run"
    exit 1
  fi
  if [[ $attempt -eq 1 ]]; then
    log "cannot reach $REPO yet; waiting for the network"
  fi
  sleep 30
done

if [[ ! -d "$HOME_DIR/.git" ]]; then
  log "cloning $REPO into $HOME_DIR"
  git clone --quiet "$REPO" "$HOME_DIR"
fi
cd "$HOME_DIR"

# Set for every git command, not only the commits: a rebase onto the GitHub
# run's push commits too, and a machine may have no identity of its own.
export GIT_AUTHOR_NAME="hogcycle-local" GIT_AUTHOR_EMAIL="bot@users.noreply.github.com"
export GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME" GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"

has_new_data() {
  git add data/
  ! git diff --cached --quiet
}

# Finish what a killed run left (ADR-0042). The one of 2026-11-09 died between
# its fetches and its commit, and a dirty tree stops every pull: the next 47
# days each failed here before fetching anything. What it left is bronze that
# may be gone upstream, so it is committed, never stashed or reset. Nothing
# in this clone holds a git lock for an hour, so an older one is a dead run's.
find .git -maxdepth 1 -name index.lock -mmin +60 -delete
if [[ -d .git/rebase-merge || -d .git/rebase-apply ]]; then
  log "a rebase was interrupted; undoing it"
  git rebase --abort
fi
git checkout --quiet main
if has_new_data; then
  git commit --quiet -m "data: left by an interrupted run (local)"
  log "committed what an interrupted run left: $(git show --stat --format= | tail -1)"
fi
git pull --quiet --rebase origin main

# launchd runs the copy in the checkout it was installed from, which may be
# weeks behind. Hand over to the one main has, so a fix that was pushed is
# running the next morning (ADR-0043). The pull stays with this copy: a broken
# script on main can still be replaced by a push.
CURRENT="$HOME_DIR/scripts/local-collector/collect.sh"
if [[ -z "${HOGCYCLE_HANDED_OVER:-}" && -f "$CURRENT" ]] && ! cmp -s "$SELF" "$CURRENT"; then
  log "running main's version of this script"
  HOGCYCLE_HANDED_OVER=1 exec /bin/bash "$CURRENT" "$@"
fi

if [[ ! -x .venv/bin/hogcycle ]] || [[ backend/pyproject.toml -nt .venv/.installed ]]; then
  log "installing the backend into .venv"
  "$PY" -m venv .venv
  .venv/bin/pip install --quiet --upgrade pip
  .venv/bin/pip install --quiet -e ./backend
  touch .venv/.installed
fi

# Partial success is still success here too: the run's own exit code says
# whether a whole source was unreachable, and the commit below keeps
# whatever did collect either way.
set +e
.venv/bin/hogcycle collect --reach cn
status=$?
set -e

if has_new_data; then
  git commit --quiet -m "data: $(date -u +%Y-%m-%d) (local)"
elif [[ "$(git rev-list --count origin/main..main)" -eq 0 ]]; then
  log "no change today"
  exit "$status"
fi

# The GitHub run may have pushed in the meantime. It writes other series'
# folders, so a rebase never meets a conflict; three tries cover a race.
for attempt in 1 2 3; do
  if git pull --quiet --rebase origin main && git push --quiet origin main; then
    log "pushed"
    exit "$status"
  fi
  log "push attempt $attempt failed; retrying"
  sleep $((attempt * 20))
done
log "could not push; the commit stays in $HOME_DIR and goes out next run"
exit 1
