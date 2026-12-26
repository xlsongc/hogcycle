import { test } from "node:test";
import assert from "node:assert/strict";
import { decimals, roundScale } from "../src/charts/base/ticks.ts";

test("bounds and steps fall on round numbers", () => {
  assert.deepEqual(roundScale(9.6, 27.6, 4), { min: 5, max: 30, interval: 5 });
  assert.deepEqual(roundScale(3602, 4390, 4), { min: 3400, max: 4600, interval: 200 });
  assert.deepEqual(roundScale(-443, 62, 4), { min: -600, max: 200, interval: 200 });
});

test("a small range does not pick up floating-point dust", () => {
  const s = roundScale(3.31, 3.52, 4);
  assert.equal(s.interval, 0.1);
  assert.equal(s.min, 3.3);
  assert.equal(s.max, 3.6);
});

test("the axis always holds the data", () => {
  for (const [lo, hi] of [[1, 1], [0, 0], [100, 100.01], [-5, 5], [9.999, 10.001]] as const) {
    const s = roundScale(lo, hi, 4);
    assert.ok(s.min <= lo && s.max >= hi && s.max > s.min, `${lo}..${hi}: ${JSON.stringify(s)}`);
  }
});

test("a tick has the decimals its step needs", () => {
  assert.deepEqual([200, 5, 1, 0.5, 0.2, 0.05].map(decimals), [0, 0, 0, 1, 1, 2]);
});
