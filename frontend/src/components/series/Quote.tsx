/**
 * The head of a series page: the latest number and its move, then what a
 * reader checks next as a grid of facts (docs/adr/0044). Today it is gold's
 * reading; on a past day, the latest one knowable then, with none of the
 * facts gold computed over today's series (docs/adr/0025).
 */

import type { ReactNode } from "react";
import type { Panel, Reading } from "@/types/generated/wall";
import { fmt } from "@/charts/base/theme";
import { Move } from "@/components/Move";
import { Position } from "@/components/Position";
import { unitOf, type Locale } from "@/i18n/locale";
import { dict } from "@/i18n/dict";
import { firstKnowable, type Known } from "@/lib/asOf";
import { granularityLetter, lagDays, periodLabel, shortDate } from "@/lib/period";
import { extremeOf } from "@/lib/readingFacts";
import { signedPct } from "@/lib/week";

export type Fact = { label: string; value: ReactNode; note?: ReactNode };

export function Facts({ items }: { items: Fact[] }) {
  return (
    <dl className="facts">
      {items.map((f) => (
        <div key={f.label}>
          <dt>{f.label}</dt>
          <dd>
            {f.value}
            {f.note && <small>{f.note}</small>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function TodayQuote({ reading: r, locale }: { reading: Reading; locale: Locale }) {
  const t = dict(locale);
  const s = t.series;
  const o = t.overview;
  const g = granularityLetter(r.granularity ?? "");
  const lag = r.published_on ? lagDays(r.obs_date, r.published_on) : null;
  const next = r.next_release;

  const facts: Fact[] = [
    {
      label: s.facts.period,
      value: periodLabel(r.obs_date, g, locale),
      note: r.stale ? <em className="stale-tag">{o.staleBadge(r.age_days ?? 0)}</em> : undefined,
    },
    {
      label: s.facts.released,
      value: r.published_on ? <span className="num">{r.published_on}</span> : s.unknown,
      note: lag == null ? undefined : lag < 0 ? s.facts.early(-lag) : s.facts.late(lag),
    },
    ...(r.yoy == null
      ? []
      : [{ label: s.facts.yoy, value: <span className="num">{signedPct(r.yoy)}</span> }]),
    ...(r.percentile == null
      ? []
      : [
          {
            label: s.facts.position,
            value: <Position reading={r} locale={locale} />,
            note: extremeOf(r, locale) ?? undefined,
          },
        ]),
    ...(next
      ? [
          {
            label: s.facts.next,
            value: next.overdue ? (
              <em className="overdue-tag">{t.readings.overdue}</em>
            ) : (
              s.facts.by(shortDate(next.usual))
            ),
            note: periodLabel(next.period, g, locale),
          },
        ]
      : []),
  ];

  return (
    <section className="quote" aria-label={s.latest}>
      <div className="quote-now">
        <p className="quote-value">
          <b>{fmt(r.value, r.unit, locale)}</b>
          <span className="quote-unit">{unitOf(r.unit, locale)}</span>
        </p>
        <Move reading={r} locale={locale} />
      </div>
      <Facts items={facts} />
    </section>
  );
}

export function PastQuote({
  panel,
  known,
  day,
  locale,
}: {
  panel: Panel;
  known: Known[];
  day: string;
  locale: Locale;
}) {
  const t = dict(locale);
  const a = t.asOf;
  const last = [...known].reverse().find((p) => p.v != null);
  if (!last) {
    const first = firstKnowable(panel);
    return (
      <section className="quote" aria-label={a.latest} aria-live="polite">
        <div>
          <p>{a.nothing(day)}</p>
          {first && (
            <p className="muted">
              {first.basis === "published" ? a.firstPublished(first.date) : a.firstLearned(first.date)}
            </p>
          )}
        </div>
      </section>
    );
  }
  return (
    <section className="quote" aria-label={a.latest} aria-live="polite">
      <div className="quote-now">
        <p className="quote-value">
          <b>{fmt(last.v, panel.unit, locale)}</b>
          <span className="quote-unit">{unitOf(panel.unit, locale)}</span>
        </p>
        <p className="move muted">{a.latest}</p>
      </div>
      <Facts
        items={[
          { label: t.series.facts.period, value: periodLabel(last.d, last.g, locale) },
          {
            label: a.knownFrom,
            value: last.p ? a.released(last.p) : a.learned(last.learned ?? ""),
          },
        ]}
      />
    </section>
  );
}
