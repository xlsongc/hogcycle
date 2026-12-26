# 44. The number, the chart, then the words

Date: 2026-12-26 · Status: Accepted

Builds on [ADR-0019](0019-overview-answers-one-question.md),
[ADR-0037](0037-pixel-type-is-an-accent.md) and
[ADR-0041](0041-one-contract-at-a-time-and-fewer-words.md). Asked for by the
owner on 12-26: a larger step up in the interface, measured against the good
investment and data sites abroad, so that it is direct, easy to read and
professional.

## Context

The site was walked page by page beside TradingView, StockAnalysis, Trading
Economics, FRED and Our World in Data. They differ in taste and agree on
five things:

- The number and its move come first, large, then the chart, then words.
- The chart is the biggest thing on the page and carries its own controls.
- A time range is one compact segmented control, shortest first: 1Y to All.
- The latest value sits on the axis, in a tag.
- The facts about a number are a grid of label and value, not a sentence.

Against that, this site had:

- A series page whose chart was 190px high, under five rows of heading,
  description, date picker and black buttons.
- A compare page with six rows of controls above its chart.
- Range buttons longest first, each a separate black pill.
- An overview that opened with a dense sentence and a strip of numbers
  before the three readings its title asks about. The three cards drew
  their sparklines at three different heights, with no scale on any of them.
- A readings table whose position bars started at a different x on every
  row, so the one column meant for comparing could not be compared. It had
  no trend, and a status column that said "live" twenty-five times.
- Axis ticks written like data (30.00, 19.00, 8.00), and a hyphen for a
  minus in some places and a true minus in others.

One was a plain bug. The compare page's chips are prerendered, where no
computed style exists, so every dot fell back to the first slot's blue and
hydration kept it. Two chips read blue while the lines were blue and orange.

## Decision

- **Every single-series view has the same order:** what it is in one line, the
  number and its move, its facts as a grid, the chart, then its releases,
  its revisions and its readings. One futures contract reads the same way.
- **A chart carries its controls.** They sit in the chart's own card, in one
  row: what is drawn on the left, the time range on the right. Choices are
  one `Segmented` control everywhere, and ranges run 1Y, 3Y, 5Y, 8Y, All.
- **A series' own chart is 360px high** with round ticks about every quarter
  of its range. The wall's panels stay small, with three ticks.
- **Ticks are written as ticks:** no more decimals than the step needs. Data
  keeps the decimals its unit has.
- **A legend is part of the page, not the canvas,** so it wraps instead of
  running into the axis on a phone.
- **The latest value is a tag at the end of the line,** in the tier's text
  colour, which is the one that clears AA.
- **The overview answers its title first.** The three cards come straight
  after the heading. They share one set of rows, so a value, a sparkline
  and a position sit at the same height in all three.
- **Each card has one related reading,** under its own name and linked to its
  own page: USDA's forecast of the herd, the main futures price, the price
  that breaks even.
- **A card's sparkline has a scale:** its window's high and low beside it,
  the window's two ends under it. These are the drawing's axis, so the
  page works them out from the points it draws, as a chart does.
- **The day's prices each carry a year's line.** The digest's sentence is
  gone from the overview; the strip's heading links to the digest.
- **The readings table compares.** Position bars share one x. Each row has
  a five-year line and the change on the reading before. The status column
  is gone: a stale or overdue series wears its tag beside its date, and a
  row with no tag is up to date.
- **One minus sign.** Every signed percentage goes through `signedPct`.
- **Colour in prerendered markup is a `var()`, never a resolved value.**

What does not change: no dual axis, no red or green for direction, nothing
on a card that gold or the contract does not carry, no word about a phase,
the type scale and the palette.

No filled area under a canvas line. The reference sites fill to the axis's
floor, but these axes do not start at zero, and a fill would stop at every
dashed stretch where nothing was measured.

## Consequences

- `Segmented` is the only toggle group. A new choice on a chart uses it.
- The as-of control moves beside a series' title and into the wall's toolbar.
  What it does is unchanged (ADR-0025).
- On a phone only the time range and the ruler stay pinned over the wall.
- A reader who wants the week in a sentence opens the digest.
- The readings table carries small lines, so the overview's HTML grows.
  Each is thinned to one pixel column at a time, keeping that column's high
  and low, so no peak is lost.
