"use client";

/**
 * The parts of a series page that depend on the day it stands on: the latest
 * reading, the history and the recent readings. Everything else on the page
 * is the same on any day, and stays server-rendered (passed in as children).
 *
 * Standing on a past day (docs/adr/0025), the page shows only what was
 * knowable then and says which clock placed each value: the publisher's
 * release, or, for a source that gives none, the day this warehouse learned
 * it. The computed facts describe today's series, so they are not shown.
 */

import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { Market, Panel, Reading } from "@/types/generated/wall";
import { fmt } from "@/charts/base/theme";
import { SeriesChart } from "@/components/series/SeriesChart";
import { PastQuote, TodayQuote } from "@/components/series/Quote";
import { AsOfControl } from "@/components/AsOfControl";
import { Cycles } from "@/components/series/Cycles";
import { Seasons } from "@/components/series/Seasons";
import { MarketHistory } from "@/components/series/MarketHistory";
import { Contract } from "@/components/series/Contract";
import type { Settle } from "@/lib/futures";
import { nameOf, pathOf, staticPath, unitOf, type Locale } from "@/i18n/locale";
import { dict } from "@/i18n/dict";
import { firstKnowable, knownOn, panelOn, type Known } from "@/lib/asOf";
import { periodLabel } from "@/lib/period";
import { useAsOf } from "@/lib/useAsOf";

const RECENT = 12;

type Props = {
  panel: Panel;
  reading: Reading | undefined;
  start: string;
  end: string;
  /** Today, as the contract knows it: the latest day worth asking about. */
  today: string;
  locale: Locale;
  /** The futures curve's history and track record, on that curve's page only. */
  market?: Market;
  /** The main continuous price's latest settle, on the curve's page. */
  main?: Settle;
  /** What the series is and who publishes it, under its name. */
  about: ReactNode;
  children: ReactNode;
};

export function SeriesBody({ panel, reading, start, end, today, locale, market, main, about, children }: Props) {
  const t = dict(locale);
  const [day, setDay] = useAsOf();
  const known = day ? knownOn(panel, day) : null;
  const first = firstKnowable(panel);
  const shown = panelOn(panel, day);
  // The chart's twin (B9): the latest dozen by default, every reading on
  // request, for a reader who cannot or would rather not hover.
  const [all, setAll] = useState(false);
  const readings = (known ?? panel.points).filter((p) => p.v != null);
  const recent = (all ? readings : readings.slice(-RECENT)).slice().reverse();
  const unit = unitOf(panel.unit, locale);

  return (
    <>
      <header className="series-head">
        <div className="head-row">
          <h1>{nameOf(panel, locale)}</h1>
          {!panel.forecast && first && (
            <AsOfControl day={day} onDay={setDay} min={first.date} max={today} locale={locale} />
          )}
        </div>
        {about}
      </header>

      {market ? (
        <Contract market={market} unit={panel.unit} main={main} day={day} locale={locale} />
      ) : known ? (
        <PastQuote panel={panel} known={known} day={day as string} locale={locale} />
      ) : (
        reading && <TodayQuote reading={reading} locale={locale} />
      )}

      {!market && (
        <section aria-labelledby="history-h">
          <h2 className="sr-only" id="history-h">
            {t.series.chartHeading}
          </h2>
          <SeriesChart panel={shown} start={start} end={day ?? end} asOf={day} locale={locale} />
          <ul className="series-links">
            <li>
              <a href={staticPath(`/data/series/${panel.id}.csv`)} download title={t.series.downloadNote}>
                {t.series.download}
              </a>
            </li>
            <li>
              <a href={staticPath(`/data/series/${panel.id}.json`)}>JSON</a>
            </li>
            <li>
              <Link href={`${pathOf(locale, "compare")}?s=${panel.id}`}>{t.series.inCompare}</Link>
            </li>
            {panel.in_wall !== false && (
              <li>
                <Link href={`${pathOf(locale, "wall")}${day ? `?asof=${day}` : ""}#${panel.id}`}>
                  {t.series.onWall}
                </Link>
              </li>
            )}
          </ul>
        </section>
      )}

      <Seasons panel={shown} locale={locale} />

      {spansCycles(shown) && <Cycles panel={shown} locale={locale} />}

      {market && <MarketHistory market={market} unit={panel.unit} day={day} locale={locale} />}

      {children}

      <section aria-labelledby="recent-h">
        <h2 className="section" id="recent-h">
          {market ? t.futures.curveTable : t.series.recentHeading}
        </h2>
        <div className={all ? "readings-wrap table-wrap" : "readings-wrap"}>
          <table className="series-table">
            <thead>
              <tr>
                <th>{t.series.cols.period}</th>
                <th>
                  {t.series.cols.value} <span className="muted">{unit}</span>
                </th>
                <th>{known ? t.asOf.knownFrom : t.series.cols.released}</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((p) => (
                <tr key={p.d}>
                  <td>{periodLabel(p.d, p.g, locale)}</td>
                  <td className="num">{fmt(p.v, panel.unit, locale)}</td>
                  <td>{whenKnown(p as Known, Boolean(known), locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {readings.length > RECENT && (
          <div className="bar">
            <button aria-pressed={all} onClick={() => setAll((v) => !v)}>
              {all ? t.series.showRecent : t.series.showAll(readings.length)}
            </button>
          </div>
        )}
      </section>
    </>
  );
}

/** Three years of readings: about one cycle. Below that there is nothing
 *  to lay over anything. */
function spansCycles(panel: Panel): boolean {
  const xs = panel.points.filter((p) => p.v != null);
  const first = xs[0]?.d;
  const last = xs[xs.length - 1]?.d;
  return !panel.forecast && !!first && !!last && Date.parse(last) - Date.parse(first) >= 3 * 365 * 86_400_000;
}

/** The release date where the source gives one; in the as-of view, the day
 *  this warehouse learned it where it does not, said as such. */
function whenKnown(p: Known, asOf: boolean, locale: Locale) {
  const t = dict(locale);
  if (p.p) return <span className="num">{p.p}</span>;
  if (asOf && p.learned) return <span className="muted">{t.asOf.learned(p.learned)}</span>;
  return <span className="muted">{t.series.unknown}</span>;
}
