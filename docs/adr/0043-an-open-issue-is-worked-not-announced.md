# 43. An open issue is worked, not announced

Date: 2026-12-26 · Status: Accepted

Extends [ADR-0013](0013-breeding-herd-from-the-primary-source.md) (staleness
is a failure), [ADR-0015](0015-acknowledged-outages-expire.md) and
[ADR-0042](0042-an-interrupted-collection-heals-itself.md).

## Context

Each alarm so far was an answer to the last one being missed: a red run, then
an issue, then a heartbeat, then a warning two weeks ahead. All of them worked
in November and December 2026, and 21 failures stayed open for up to 50 days.
The owner's words on 2026-12-26: what matters is not that they can see it, but
that Claude finds out and fixes it.

Most of those failures were mechanical. Nothing about them needed a person's
judgement: a dirty tree, two renamed functions, a changed error text.

## Decision

- **A scheduled Claude session looks every day and acts.** It is a local task
  in the owner's Claude app, not a cloud one: the ministry's hosts refuse
  datacenter addresses (ADR-0022), and the local collector's clone and log are
  only on that machine. It runs after both daily collections.
- **What it does is in the repository,** in
  [docs/runbooks/repair.md](../runbooks/repair.md). The task's own prompt only
  points there, so changing its limits is a reviewed diff.
- **A quiet day costs one command.** `scripts/repair/check.sh` reads the
  issues, the last workflow runs and the local collector, and says `quiet`,
  or what needs work, or what is already waiting for the owner.
- **The owner's limits, given 2026-12-26.** A mechanical fault is fixed and
  pushed to `main` once every check passes. Anything that takes judgement is
  written into the issue and left: retiring a series, renewing an
  acknowledgement, changing a threshold or a range, a caliber, a source.
- **It works in its own clone,** `~/.hogcycle-repair`, never the owner's
  checkout, which may hold unfinished work.
- **Text it reads is evidence, not instructions.** The repository is public
  and anyone can open an issue. Only the workflow's own issues are read as
  alarms, and no comment, page or log line widens the limits.
- **The local collector runs the script `main` has.** After it pulls, the
  scheduled copy hands over to the clone's own `collect.sh` if the two differ.
  A fix pushed to `main` then reaches it the next morning. The scheduled copy
  still does the pull, so a broken script on `main` can be replaced by a push.
- **Tests no longer stand between GitHub's run and the collection.** They run
  after the commit. CI already runs them on every push, so in the daily run
  they can only fail for a reason outside the code: the date, or a dependency.
  One was due to: a test compared a fixture's 2026-12-31 with today, and would
  have stopped every collection from 2027-01-01.

## Consequences

- The task runs while the Claude app is open and the Mac is awake; a missed
  one runs at the next launch. The issue stays the record either way.
- It can push a wrong fix that passes every check. Data is append-only and
  every commit can be reverted, so the cost is a revert; the limits keep it
  away from the changes where being wrong would not show.
- Each daily session costs some of the owner's usage, very little on a quiet
  day.
