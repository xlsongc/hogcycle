/**
 * Where a reading sits in its own history: a track from the lowest reading
 * to the highest, a mark at today's percentile, and the percentile in
 * words. The track has one width everywhere, so a column of them can be
 * compared by eye (docs/adr/0044).
 */

import type { Reading } from "@/types/generated/wall";
import type { Locale } from "@/i18n/locale";
import { dict } from "@/i18n/dict";

export function Position({ reading: r, locale }: { reading: Reading; locale: Locale }) {
  const c = dict(locale).readings;
  if (r.percentile == null) {
    return (
      <span className="muted" title={c.noPositionTitle}>
        —
      </span>
    );
  }
  return (
    <span className="position" title={c.positionTitle(r.percentile, r.history_years ?? null)}>
      <span className="strip" aria-hidden="true">
        <i style={{ left: `${r.percentile}%` }} />
      </span>
      <span className="position-text num">
        {c.ordinal(r.percentile)}
        {r.history_years != null && <span className="muted"> · {c.span(r.history_years)}</span>}
      </span>
    </span>
  );
}
