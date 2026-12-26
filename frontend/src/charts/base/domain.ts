/**
 * A y-range snapped to round numbers around the data.
 *
 * ECharts' own `scale: true` still reaches for a tick interval that often
 * lands on zero, which on a 104px panel spends half the height on empty
 * space below the series. These panels compare a series against *its own*
 * history, not against zero, so the baseline carries no meaning worth that
 * much room. A threshold line is folded in so it can never fall outside.
 */

import type { Panel } from "@/types/generated/wall";
import { decimals, niceStep, roundScale } from "./ticks";

export type Scale = {
  min: number;
  max: number;
  /** The step between ticks, and the decimals a tick on it needs. */
  interval: number;
  digits: number;
};

/** `fine` is for a chart tall enough to carry four or five gridlines; a
 *  wall panel gets three: floor, midpoint, ceiling. */
export function domain(panel: Panel, from: string, to: string, fine = false): Scale | null {
  const all = panel.points.map((p) => p.v).filter((v): v is number => v != null);
  // Fitted to what the window shows. Scaled to the whole history, a five-year
  // view of 能繁母猪 drew 3,780-4,300 on a 2,900-4,800 axis and read as flat.
  // Segments that cross the window's edge are clipped by the chart.
  const shown = panel.points
    .filter((p) => p.d >= from && p.d <= to)
    .map((p) => p.v)
    .filter((v): v is number => v != null);
  const values = shown.length ? shown : all;
  if (!values.length) return null;

  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (panel.threshold) {
    lo = Math.min(lo, panel.threshold.value);
    hi = Math.max(hi, panel.threshold.value);
  }
  if (fine) {
    const s = roundScale(lo, hi, 4);
    return { ...s, digits: decimals(s.interval) };
  }
  // Round to a unit scaled to the *padding*, not to the range. Sizing the
  // unit off the range makes it coarse enough that flooring drops a series
  // whose floor is well above zero — 仔猪价格 spans 20-110 and would snap to
  // 0-150, spending a fifth of a 104px panel on space the data never visits.
  const pad = (hi - lo) * 0.06 || Math.abs(hi) * 0.05 || 1;
  const unit = niceStep(pad);
  const min = Math.floor((lo - pad) / unit) * unit;
  let steps = Math.round(Math.ceil((hi + pad) / unit) - min / unit);
  // An even count, so the midpoint is a round number too.
  steps += steps % 2;
  return {
    min,
    max: min + steps * unit,
    interval: (steps / 2) * unit,
    digits: decimals(unit),
  };
}
