# 45. 猪粮比价 comes from the office that publishes it

Date: 2026-12-26 · Status: Accepted

Completes [ADR-0018](0018-weekly-prices-from-the-ministry.md), which moved the
other two weekly mirrors to their primary and left this one without any.
Settles the decision in
[2026-10-21-hog-corn-ratio-decision](../specs/2026-10-21-hog-corn-ratio-decision.md).

## Context

`hog_corn_ratio` is 发改委's weekly ratio, the caliber the 5:1 line is defined
on. It came from the 玄田 mirror, which froze at 2026-08-19. The only primary
known was 中国价格信息网, which prints it as an image. The acknowledgement was
to lapse on 2026-12-31, with retirement as the default. On 10-29 the owner
asked to keep the series and look for a readable source from 12-17.

There is one. 发改委价格监测中心 has its own site, `www.jgjcndrc.org.cn`, with
a column 生猪出场价与玉米价格周报. On 2026-12-26 it listed 458 articles from
2017-09-20 to 2026-12-16. Each is an HTML table, not an image: 生猪价格,
玉米价格 and 猪粮比价 for one Wednesday, with the day it was posted. The pages
read their list and their articles as JSON from the site's own open address,
with no login.

It had stood still itself: the seven weeks after 2026-06-24 were posted
together around 08-18. That is probably why it was passed over.

## The check against the mirror

Every article was read and set against what silver holds.

| | |
|---|---|
| Weeks in both | 309 |
| Weeks that differ | **0** |
| Weeks the mirror missed, before it froze | 9 |
| Weeks since it froze | 16 |
| Years before the mirror's first week | 2.3 (from 2017-09-20) |
| Weeks only the mirror has | 5 |

The mirror copied this report. So it is one caliber and one indicator, and
the id stays.

Of the five, 2020-07-31 is the mirror's misdating of 07-29. 2023-09-27,
2024-12-18 and 2025-03-26 are weeks whose article is missing from the list,
and the next article's 「比…涨跌」 names each of them. 2023-10-04 is not a
survey week: the 10-11 article compares itself with 09-27. The mirror
repeated a value over the holiday.

## Decision

- **A new adapter, `ndrc_weekly`,** reads the newest articles in the list.
  `hog_corn_ratio` uses it. `upstream_dark` is removed.
- **The list is asked for in one request.** Articles posted together have no
  fixed order: read page by page, 2026-08-12 came twice and 2026-07-22 not at
  all. A list shorter than asked for is a failure.
- **The table's own date is the observation's day.** Two titles are wrong
  (2020-12-25 for 12-23, 2023-06-30 for 06-28); the tables are not. The
  title must still fall within three days of the table, because last week's
  table under this week's title would be exactly seven off.
- **The ratio is taken as printed and checked against the two prices beside
  it.** More than 2% apart aborts the batch. Over 455 articles the worst is
  0.8%, one mistyped corn price (2.42 for 2.40 on 2026-09-30); all the
  others are within 0.2%.
- **`published_on` is the day the article states.** An article posted again
  carries its new date: 2026-12-02 says 12-14. Such a date can be late,
  never early, so a backtest cannot see ahead through it.
- **Bronze keeps the table as text,** cells split by tabs and rows by lines,
  as ADR-0018 did for the ministry's articles.
- **Articles filed in the column by mistake are skipped by title.** Three are
  a feed-ratio report.

## Consequences

- The series is live again, dated, and runs from 2017. `hogcycle published`
  answers for it for the first time.
- The 5:1 line has a current week to stand against.
- With the weeks since August the 500-county ratio runs 0.23 below this one on
  average over 252 weeks, not 0.26, and over the last year about level. The
  page's copy says 0.23. The warning band in `quality.py` is not moved.
- `reach` is `anywhere`. The site answered a GitHub runner on 2026-12-26
  (probe run 51944454969), so the series does not wait for the owner's
  machine to be on (ADR-0022).
- The mirror's 2023-10-04 row stays in silver and on the chart: one flat
  week, repeating a true value. Silver is not edited for it.
- The same table prints 发改委's weekly 生猪出场价格 and 玉米批发价格. Only the
  monthly hog price is collected today. Adding the two is a decision about
  how many hog prices the wall should show, so it is not made here. Bronze
  has the numbers from today on (ADR-0027).
