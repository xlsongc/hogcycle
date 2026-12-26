"use client";

/**
 * The two choices most charts share: the time window, and where a reading
 * goes on the time axis (its period, or the day it was published). Kept
 * here so every page offers them in the same words and the same order.
 */

import type { Align } from "@/lib/useAlign";
import { PRESETS, type Range } from "@/lib/range";
import type { Locale } from "@/i18n/locale";
import { dict } from "@/i18n/dict";
import { Segmented } from "./Segmented";
import { Term } from "./Term";

export function RangeControl({
  range,
  onRange,
  onReset,
  locale,
}: {
  range: Range;
  onRange: (r: Range) => void;
  onReset: () => void;
  locale: Locale;
}) {
  const t = dict(locale);
  return (
    <div className="seg-field range-control">
      {range.kind === "custom" && (
        <button type="button" className="link-button" onClick={onReset}>
          {t.wall.reset}
        </button>
      )}
      <Segmented
        label={t.window.label}
        options={PRESETS.map((p) => ({ value: p, label: t.window.ranges[p] }))}
        value={range.kind === "preset" ? range.preset : null}
        onChange={(preset) => onRange({ kind: "preset", preset })}
      />
    </div>
  );
}

export function AlignControl({
  align,
  onAlign,
  locale,
}: {
  align: Align;
  onAlign: (a: Align) => void;
  locale: Locale;
}) {
  const o = dict(locale).overview;
  return (
    <Segmented
      label={o.align}
      lead={
        <Term id="releaseVsPeriod" locale={locale}>
          {o.align}
        </Term>
      }
      options={[
        { value: "period", label: o.alignPeriod },
        { value: "release", label: o.alignRelease },
      ]}
      value={align}
      onChange={onAlign}
    />
  );
}
