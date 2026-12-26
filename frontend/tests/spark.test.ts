import { test } from "node:test";
import assert from "node:assert/strict";
import { spark } from "../src/lib/spark.ts";
import type { Point } from "../src/types/generated/wall.ts";

const day = (i: number) => new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10);
const pt = (d: string, v: number | null): Point => ({ d, v, g: "D" }) as Point;

test("a daily year thinned to a small box keeps its peak and its trough", () => {
  const pts = Array.from({ length: 366 }, (_, i) => pt(day(i), i === 100 ? 50 : i === 200 ? 1 : 20));
  const s = spark(pts, day(0), day(365), 60, 20)!;
  const ys = [...s.path.matchAll(/,([\d.]+)/g)].map((m) => Number(m[1]));
  assert.ok(ys.length <= 60 * 4 + 4, `${ys.length} points`);
  assert.equal(Math.min(...ys), 2);
  assert.equal(Math.max(...ys), 18);
  assert.equal(s.hi, 50);
  assert.equal(s.lo, 1);
});

test("the last reading sits where its date falls, not at the edge", () => {
  const s = spark([pt("2025-01-01", 1), pt("2025-07-02", 3)], "2025-01-01", "2026-01-01", 100, 20)!;
  assert.ok(Math.abs(s.last.x - 0.4986) < 0.001);
});

test("readings outside the window, and empty ones, are not drawn", () => {
  const pts = [pt("2020-01-01", 99), pt("2025-01-01", 1), pt("2025-02-01", null), pt("2025-03-01", 2)];
  const s = spark(pts, "2024-12-01", "2025-12-01", 100, 20)!;
  assert.equal(s.hi, 2);
  assert.equal(spark(pts, "2025-02-15", "2025-12-01", 100, 20), null);
});

test("a flat series is a line across the middle", () => {
  const s = spark([pt("2025-01-01", 5), pt("2025-02-01", 5)], "2025-01-01", "2025-02-01", 10, 20)!;
  assert.equal(s.last.y, 0.5);
});
