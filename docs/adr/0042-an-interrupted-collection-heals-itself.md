# 42. An interrupted collection heals itself, and a renamed function is not an outage

Date: 2026-12-26 · Status: Accepted

Extends [ADR-0022](0022-collect-where-the-source-answers.md),
[ADR-0023](0023-a-collector-that-stops-is-a-failure-too.md) and
[ADR-0028](0028-a-failure-says-which-kind-it-is.md).

## Context

On 2026-12-26 21 series and source groups were failing, and had been for up
to 50 days. Every source was answering. Three faults of ours did it:

- **The local collector locked itself out.** The run of 2026-11-09 was killed
  after 22 of 27 fetches and before its commit. A dirty tree stops
  `git pull --rebase`, so each of the next 47 daily runs died on "You have
  unstaged changes" before it fetched anything.
- **akshare renamed two functions.** 1.20.45 turned `index_hog_spot_price`
  into `futures_hog_spot_price`, and 1.20.46 turned `stock_zh_a_daily` into
  `stock_zh_a_hist_sina`. The dependency was `akshare>=1.18` and the GitHub
  runner installs afresh each day, so a release upstream stopped eight series
  in mid-November with no change here.
- **The futures curve recognised an unlisted contract by akshare's wording.**
  The wording changed twice in three weeks ("Length mismatch", then "None of
  Index", then 未获取到), and one contract that did not exist yet failed the
  six that did.

The alarms worked. The stale-series issue opened on 11-07 and named every
group, and every run since was red. Nobody read it. A louder alarm would not
have been read either, so this ADR removes the causes; who acts on the next
one is [ADR-0043](0043-an-open-issue-is-worked-not-announced.md).

The gap also cost one thing a later run does not ask for: LH2611 traded its
last day on 11-13, and a December run starts at December's contracts.

## Decision

- **The collector finishes what an interrupted run left.** Before it pulls,
  `collect.sh` undoes a half-done rebase, removes a git lock older than an
  hour, and commits whatever is uncommitted under `data/`. It never stashes
  or resets: those rows are bronze that may not be there to fetch again.
  Only its own clone is touched.
- **A kill cannot leave half a file.** Bronze blobs and silver parts are
  written to a temporary name and renamed into place. A torn blob was the
  worse case: it is content-addressed, so it would never be written again.
- **akshare is pinned to an exact version.** A bump is a reviewed diff. The
  names in `config/sources.yaml` are ours: a function akshare renames is
  mapped in the adapter (`RENAMED`), because `spec.source` is built from the
  name. Changing the config would tell replay that every older snapshot came
  from another publisher. A test checks that every configured function exists
  in the pinned version.
- **Which futures contracts exist is read from their places.** Listed
  contracts are one unbroken run of delivery months, and from the current
  month on there are always at least as many as there are contract months in a
  year (six). A contract with no answer beyond the last one that has is not
  listed yet. A hole in the run, or fewer than six, fails. No error text is
  read.
- **A daily run asks two months back for futures,** one more request, so a
  gap over a month end closes by itself.

## Checked before switching

The renamed functions were read live on 2026-12-26 and compared with silver
day by day: 14,728 equity closes, 590 hog prices and 549 weights in common,
none different. They are the same series, so they continue under the same ids.

## Consequences

- A missed day costs that day at most. The daily 玄田 series keep about a
  year upstream (ADR-0004), so the 47-day hole closes on the next run.
- Dates in the hole are honest: rows collected late carry the late
  `fetched_at`, and an as-of view of late November still shows what this
  warehouse did not have then.
- A pinned akshare goes out of date. When a host changes its answer, the run
  fails as `structure`, and the fix starts with trying a newer version.
