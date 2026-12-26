/**
 * Round steps for a y axis. No imports, so `node --test` runs it as it
 * stands.
 *
 * A tick is a reading aid, not data: it falls on a round number and carries
 * no more decimals than the step between two of them needs (docs/adr/0044).
 */

/** Smallest of 1, 2 or 5 × 10^n that is at least `x`. 2.5 is left out: it
 *  makes labels like 22.5 that read as data rather than as ticks. */
export function niceStep(x: number): number {
  const magnitude = Math.pow(10, Math.floor(Math.log10(x)));
  return [1, 2, 5, 10].map((m) => m * magnitude).find((u) => u >= x * 0.999) ?? magnitude * 10;
}

/** Bounds on round numbers around [lo, hi] and the step between ticks, for
 *  about `n` intervals. */
export function roundScale(
  lo: number,
  hi: number,
  n: number
): { min: number; max: number; interval: number } {
  const spread = hi - lo || Math.abs(hi) * 0.1 || 1;
  const step = niceStep(spread / n);
  // Off the edge by a sliver, so the line never runs along the frame.
  const slack = spread * 0.02;
  return {
    min: clean(Math.floor((lo - slack) / step) * step, step),
    max: clean(Math.ceil((hi + slack) / step) * step, step),
    interval: step,
  };
}

/** How many decimals a step needs: 5 → 0, 0.5 → 1, 0.02 → 2. */
export function decimals(step: number): number {
  return Math.max(0, Math.min(4, Math.ceil(-Math.log10(step) - 1e-9)));
}

/** 0.30000000000000004 → 0.3. */
function clean(v: number, step: number): number {
  return Number(v.toFixed(decimals(step)));
}
