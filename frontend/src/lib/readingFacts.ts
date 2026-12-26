/**
 * The words and marks a reading's computed facts become, shared by every
 * page so that two of them cannot describe one number two ways.
 */

import type { Reading } from "@/types/generated/wall";
import type { Locale } from "@/i18n/locale";
import { dict } from "@/i18n/dict";

export type Dir = "up" | "down" | null;

/** The latest move's direction: the change on the reading before, or, for a
 *  series a percentage cannot describe, the run it is in. */
export function dirOf(r: Reading): Dir {
  if (r.change) return r.change.pct < 0 ? "down" : r.change.pct > 0 ? "up" : null;
  return r.streak?.dir ?? null;
}

/** A multi-year low or high, when the latest reading is one. */
export function extremeOf(r: Reading, locale: Locale): string | null {
  return r.extreme
    ? dict(locale).overview.extreme(r.extreme.kind, r.extreme.since, r.extreme.all)
    : null;
}

export function arrow(dir: Dir): string {
  return dir === "down" ? "▼" : dir === "up" ? "▲" : "•";
}
