"use client";

/**
 * The strip that stays pinned above the wall while it scrolls: the time
 * window, and a time axis that carries the hovered date.
 */

import type { ReactNode } from "react";
import type { Range } from "@/lib/range";
import type { Align } from "@/lib/useAlign";
import { TimeRuler } from "@/charts/TimeRuler";
import type { Locale } from "@/i18n/locale";
import { AlignControl, RangeControl } from "@/components/ChartControls";

type Props = {
  range: Range;
  min: string;
  max: string;
  group: string;
  onRange: (r: Range) => void;
  onReset: () => void;
  align: Align;
  onAlign: (a: Align) => void;
  locale: Locale;
  /** What else scopes the wall: the day it stands on. */
  children?: ReactNode;
};

export function WallToolbar({
  range,
  min,
  max,
  group,
  onRange,
  onReset,
  align,
  onAlign,
  locale,
  children,
}: Props) {
  return (
    <div className="wall-toolbar">
      <div className="chart-bar">
        {children}
        <AlignControl align={align} onAlign={onAlign} locale={locale} />
        <RangeControl range={range} onRange={onRange} onReset={onReset} locale={locale} />
      </div>
      <TimeRuler group={group} min={min} max={max} />
    </div>
  );
}
