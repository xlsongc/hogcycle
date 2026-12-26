/**
 * How a reading moved: the change on the one before it, then the run it
 * extends. Both are gold's (gold/facts.py). In ink with an arrow, never red
 * or green: direction is shown, not judged.
 */

import type { Reading } from "@/types/generated/wall";
import type { Locale } from "@/i18n/locale";
import { dict } from "@/i18n/dict";
import { granularityLetter } from "@/lib/period";
import { arrow, dirOf } from "@/lib/readingFacts";
import { signedPct } from "@/lib/week";

export function Move({ reading: r, locale }: { reading: Reading; locale: Locale }) {
  const o = dict(locale).overview;
  if (!r.change && !r.streak) return null;
  const dir = dirOf(r);
  return (
    <p className="move">
      <b className="num">
        <span aria-hidden="true">{arrow(dir)}</span>{" "}
        {r.change
          ? signedPct(r.change.pct)
          : r.streak && o.streak(r.streak.dir, r.streak.n, granularityLetter(r.granularity ?? ""))}
      </b>
      {r.change && (
        <span className="muted num">
          {o.since(r.change.since)}
          {r.streak &&
            ` · ${o.streak(r.streak.dir, r.streak.n, granularityLetter(r.granularity ?? ""))}`}
        </span>
      )}
    </p>
  );
}
