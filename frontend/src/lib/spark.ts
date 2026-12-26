/**
 * The geometry of a small line: where each reading falls in a box, thinned
 * to what the box can show.
 *
 * A daily series puts thirty readings on one pixel column of a table's
 * trend line. Each column keeps its first, lowest, highest and last, so the
 * line is short and no peak is lost. Only types are imported, so the tests
 * run it as it stands.
 */

import type { Point } from "@/types/generated/wall";

export type Spark = {
  /** An SVG path in a w × h box. */
  path: string;
  /** The last reading's place, as shares of the box from its top left. */
  last: { x: number; y: number };
  lo: number;
  hi: number;
};

/** Room kept above the highest and below the lowest reading, so a 2px line
 *  is not cut by the edge of the box. */
const PAD = 2;

export function spark(
  points: Point[],
  from: string,
  to: string,
  w: number,
  h: number
): Spark | null {
  const pts = points.filter(
    (p): p is Point & { v: number } => p.v != null && p.d >= from && p.d <= to
  );
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (!first || !last || pts.length < 2) return null;

  const t0 = Date.parse(from);
  const span = Date.parse(to) - t0 || 1;
  const vs = pts.map((p) => p.v);
  const lo = Math.min(...vs);
  const hi = Math.max(...vs);
  const x = (d: string) => ((Date.parse(d) - t0) / span) * w;
  const y = (v: number) => (hi === lo ? h / 2 : PAD + (1 - (v - lo) / (hi - lo)) * (h - 2 * PAD));

  const kept: { x: number; y: number }[] = [];
  let column: { x: number; y: number }[] = [];
  const flush = () => {
    if (!column.length) return;
    const ys = column.map((p) => p.y);
    const keep = new Set([0, column.length - 1, ys.indexOf(Math.min(...ys)), ys.indexOf(Math.max(...ys))]);
    kept.push(...column.filter((_, i) => keep.has(i)));
    column = [];
  };
  for (const p of pts) {
    const at = { x: x(p.d), y: y(p.v) };
    if (column.length && Math.floor(at.x) !== Math.floor(column[0]!.x)) flush();
    column.push(at);
  }
  flush();

  return {
    path: kept.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(""),
    last: { x: x(last.d) / w, y: y(last.v) / h },
    lo,
    hi,
  };
}
