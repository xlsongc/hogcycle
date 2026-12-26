/**
 * Every reading on the causal wall, one row each, grouped by tier.
 *
 * Replaces the grid of equal-sized tiles, where thirteen boxes of identical
 * weight left the eye nowhere to land. A table lets the reader scan one
 * column down the whole chain: the trend, the change, the position on
 * tracks that share one x (docs/adr/0044). A series that stopped, or whose
 * next value is late, wears a tag beside its date; a row without one is up
 * to date.
 */

import Link from "next/link";
import type { Panel, Reading } from "@/types/generated/wall";
import { fmt } from "@/charts/base/theme";
import { nameOf, seriesPath, unitOf, type Locale } from "@/i18n/locale";
import { dict } from "@/i18n/dict";
import { Position } from "@/components/Position";
import { tierVars } from "@/lib/tier";
import { granularityLetter, periodLabel } from "@/lib/period";
import { signedPct } from "@/lib/week";
import { SectionHead } from "@/components/shell/SectionHead";
import { Sparkline } from "./Sparkline";

const TIERS: Reading["tier"][] = ["capacity", "margin", "price", "noise"];

export function ReadingsTable({
  readings,
  panels,
  end,
  locale,
  index,
}: {
  readings: Reading[];
  panels: Panel[];
  end: string;
  locale: Locale;
  index?: string;
}) {
  const t = dict(locale);
  const copy = t.readings;

  return (
    <section aria-labelledby="readings-h">
      <SectionHead id="readings-h" index={index} title={copy.heading} note={copy.note} locale={locale} />
      <div className="readings-wrap">
        <table className="readings">
          <thead>
            <tr>
              <th>{copy.name}</th>
              <th className="c-trend">{copy.trend}</th>
              <th>{copy.value}</th>
              <th>{copy.change}</th>
              <th>{copy.yoy}</th>
              <th className="c-position">{copy.position}</th>
              <th>{copy.asOf}</th>
            </tr>
          </thead>
          {TIERS.map((tier) => {
            const rows = readings.filter((r) => r.tier === tier);
            if (!rows.length) return null;
            return (
              <tbody key={tier} style={tierVars(tier)}>
                <tr className="tier-row">
                  <th colSpan={7}>{t.chart.tierNote[tier]}</th>
                </tr>
                {rows.map((r) => (
                  <Row key={r.id} r={r} panel={panels.find((p) => p.id === r.id)} end={end} locale={locale} />
                ))}
              </tbody>
            );
          })}
        </table>
      </div>
    </section>
  );
}

function Row({ r, panel, end, locale }: { r: Reading; panel?: Panel; end: string; locale: Locale }) {
  const t = dict(locale);
  const copy = t.readings;
  const g = granularityLetter(r.granularity ?? "") as keyof typeof t.granularity;
  return (
    <tr className={r.stale ? "stale" : undefined}>
      <td className="c-name">
        <Link href={seriesPath(locale, r.id)}>{nameOf(r, locale)}</Link>
      </td>
      <td className="c-trend">
        {panel && <Sparkline panel={panel} end={end} width={96} locale={locale} />}
      </td>
      <td className="c-value">
        <b className="num">{fmt(r.value, r.unit, locale)}</b>{" "}
        <span className="muted">{unitOf(r.unit, locale)}</span>
      </td>
      <td
        className="c-change num"
        data-label={copy.change}
        title={r.change ? t.overview.since(r.change.since) : undefined}
      >
        {r.change ? signedPct(r.change.pct) : "—"}
      </td>
      <td className="c-yoy num" data-label={copy.yoy}>
        {r.yoy == null ? "—" : signedPct(r.yoy)}
      </td>
      <td className="c-position">
        <Position reading={r} locale={locale} />
      </td>
      <td className="c-date" title={t.chart.granularityName[g]}>
        {r.stale ? (
          <em className="stale-tag" title={t.gauge.staleSince(r.obs_date, r.age_days ?? 0)}>
            {t.gauge.stale}
          </em>
        ) : r.next_release?.overdue ? (
          <em
            className="overdue-tag"
            title={copy.overdueTitle(periodLabel(r.next_release.period, g, locale), r.next_release.by)}
          >
            {copy.overdue}
          </em>
        ) : null}
        <span className="num">{r.obs_date}</span>
        <span className="c-gran">{t.granularity[g]}</span>
      </td>
    </tr>
  );
}
