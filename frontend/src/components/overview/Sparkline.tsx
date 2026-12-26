/**
 * A series' recent shape, drawn as a server-rendered SVG.
 *
 * Not ECharts: a card needs the shape and where the latest reading sits in
 * it, nothing to hover, and a canvas per card would mean a chart instance
 * and a hydration pass for a picture that never changes. The y range is the
 * window's own low to high; with `scale` the drawing says so, with both
 * beside it and the window's two ends below (docs/adr/0044).
 *
 * The SVG stretches to its box, so the line keeps its weight through
 * non-scaling strokes, and the end dot is an element of its own, which a
 * stretched circle would not survive.
 */

import type { Panel } from "@/types/generated/wall";
import { fmt } from "@/charts/base/theme";
import type { Locale } from "@/i18n/locale";
import { shiftMonths } from "@/lib/dates";
import { spark } from "@/lib/spark";

const W = 240;
const H = 48;

type Props = {
  panel: Panel;
  end: string;
  years?: number;
  /** What a screen reader hears; without it the line is decoration beside
   *  numbers that already say as much. */
  label?: string;
  /** The box's width in drawing units: about its width in pixels. */
  width?: number;
  scale?: boolean;
  locale: Locale;
};

export function Sparkline({ panel, end, years = 5, label, width = W, scale, locale }: Props) {
  const from = shiftMonths(end, -12 * years);
  const s = spark(panel.points, from, end, width, H);
  if (!s) return null;
  const line = (
    <span className="spark" role={label ? "img" : undefined} aria-label={label} aria-hidden={!label}>
      <svg viewBox={`0 0 ${width} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        <path className="spark-line" d={s.path} vectorEffect="non-scaling-stroke" />
      </svg>
      <i className="spark-dot" style={{ left: `${pc(s.last.x)}%`, top: `${pc(s.last.y)}%` }} />
    </span>
  );
  if (!scale) return line;
  return (
    <div className="spark-chart">
      {line}
      <span className="spark-y num" aria-hidden="true">
        <span>{fmt(s.hi, panel.unit, locale)}</span>
        <span>{fmt(s.lo, panel.unit, locale)}</span>
      </span>
      <span className="spark-x num" aria-hidden="true">
        <span>{from.slice(0, 7)}</span>
        <span>{end.slice(0, 7)}</span>
      </span>
    </div>
  );
}

function pc(share: number): number {
  return Math.round(share * 1000) / 10;
}
