/**
 * The day's prices: the readings a reader checks every morning, each with
 * its latest move, its last twelve months and the date it is for. The
 * heading leads to the digest, which tells the week they are part of.
 *
 * Every number is a reading the contract carries and every move is gold's
 * own `change` (ADR-0019): the strip arranges, it does not compute. Moves
 * are drawn in ink, with an arrow, never red or green.
 */

import Link from "next/link";
import type { Panel, Reading, Week } from "@/types/generated/wall";
import { fmt } from "@/charts/base/theme";
import { nameOf, pathOf, seriesPath, unitOf, type Locale } from "@/i18n/locale";
import { dict } from "@/i18n/dict";
import { arrow, dirOf } from "@/lib/readingFacts";
import { shortDate } from "@/lib/period";
import { signedPct, weekRange } from "@/lib/week";
import { tierVars } from "@/lib/tier";
import { SectionHead } from "@/components/shell/SectionHead";
import { Sparkline } from "./Sparkline";

// Daily and weekly prices along the chain, spot before futures before
// inputs before the retail end.
const IDS = [
  "hog_price_wai3",
  "lh_futures_main",
  "piglet_price",
  "corn_price",
  "soymeal_price_county",
  "pork_price_county",
];

type Props = {
  readings: Reading[];
  panels: Panel[];
  week?: Week;
  end: string;
  locale: Locale;
  index?: string;
};

export function Ticker({ readings, panels, week, end, locale, index }: Props) {
  const t = dict(locale);
  const shown = IDS.flatMap((id) => readings.filter((r) => r.id === id && r.value != null));
  if (!shown.length) return null;
  return (
    <section aria-labelledby="prices-h">
      <SectionHead
        id="prices-h"
        index={index}
        title={t.overview.pricesHeading}
        note={t.overview.pricesNote}
        aside={
          week && (
            <Link href={pathOf(locale, "week")}>
              {t.week.read(weekRange(week.start, week.end, locale, true))} →
            </Link>
          )
        }
        locale={locale}
      />
      <ul className="ticker">
        {shown.map((r) => {
          const panel = panels.find((p) => p.id === r.id);
          return (
            <li key={r.id} style={tierVars(r.tier)}>
              <Link href={seriesPath(locale, r.id)}>
                <span className="ticker-name" title={nameOf(r, locale)}>
                  {nameOf(r, locale)}
                </span>
                <span className="ticker-value">
                  <b>{fmt(r.value, r.unit, locale)}</b> <small>{unitOf(r.unit, locale)}</small>
                </span>
                <span className="ticker-move num">
                  {r.change && (
                    <b>
                      <span aria-hidden="true">{arrow(dirOf(r))}</span> {signedPct(r.change.pct)}
                    </b>
                  )}
                  <span className="muted">{shortDate(r.obs_date)}</span>
                </span>
                {panel && <Sparkline panel={panel} end={end} years={1} width={160} locale={locale} />}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
