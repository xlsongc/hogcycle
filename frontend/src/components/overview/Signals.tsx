/**
 * The three readings the cycle turns on, in causal order: capacity, the
 * price it becomes, and the margin that decides whether capacity follows.
 *
 * Each card answers the questions a reader has about one number, in the
 * order they have them: what is it, how big, which way has it been going,
 * how unusual is that, and how old is it. Every line is a fact gold computed
 * (gold/facts.py) or a field the contract carries; the card arranges them
 * and decides nothing. A stale reading keeps its card and says so first,
 * because a card that quietly showed August's number in October would be
 * the silent failure the collector guards against.
 *
 * The cards share one set of rows (subgrid), so a value, a sparkline and a
 * position sit at the same height in all three (docs/adr/0044).
 */

import Link from "next/link";
import type { Panel, Reading } from "@/types/generated/wall";
import { fmt } from "@/charts/base/theme";
import { nameOf, seriesPath, unitOf, type Locale } from "@/i18n/locale";
import { dict } from "@/i18n/dict";
import { granularityLetter, lagDays, periodLabel, shortDate } from "@/lib/period";
import { extremeOf } from "@/lib/readingFacts";
import { signedPct } from "@/lib/week";
import { Move } from "@/components/Move";
import { Position } from "@/components/Position";
import { Sparkline } from "./Sparkline";
import { tierVars } from "@/lib/tier";

export type Role = "capacity" | "price" | "margin";

/** `beside` is a related reading, shown under its own name and linked to its
 *  own page: it is another measurement, never part of this one. */
export type Signal = { role: Role; reading: Reading; panel: Panel; beside?: Reading };

type Props = { signals: Signal[]; end: string; locale: Locale };

export function Signals({ signals, end, locale }: Props) {
  return (
    <div className="signals">
      {signals.map((s) => (
        <SignalCard key={s.role} {...s} end={end} locale={locale} />
      ))}
    </div>
  );
}

function SignalCard({
  role,
  reading: r,
  panel,
  beside,
  end,
  locale,
}: Signal & { end: string; locale: Locale }) {
  const t = dict(locale);
  const o = t.overview;
  const g = granularityLetter(r.granularity ?? "");
  const name = nameOf(r, locale);
  const extreme = extremeOf(r, locale);
  const next = r.next_release;

  return (
    <article className={r.stale ? "signal stale" : "signal"} style={tierVars(r.tier)}>
      <header>
        <span className="signal-role">{t.tier[role]}</span>
        <span className="signal-note">{o.role[role]}</span>
      </header>
      <div>
        <h2>
          <Link href={seriesPath(locale, r.id)}>{name}</Link>
        </h2>
        <p className="signal-value">
          <b>{fmt(r.value, r.unit, locale)}</b>
          <span className="signal-unit">{unitOf(r.unit, locale)}</span>
        </p>
        <Move reading={r} locale={locale} />
        {r.stale && <p className="signal-stale">{o.staleBadge(r.age_days ?? 0)}</p>}
      </div>
      <Sparkline
        panel={panel}
        end={end}
        label={t.chart.panelLabel(name, unitOf(r.unit, locale), panel.points.length)}
        scale
        locale={locale}
      />
      <dl className="signal-facts">
        <div>
          <dt>{t.readings.position}</dt>
          <dd>
            <Position reading={r} locale={locale} />
            {extreme && <small>{extreme}</small>}
          </dd>
        </div>
        <div>
          <dt>{t.readings.yoy}</dt>
          <dd className="num">{r.yoy == null ? "—" : signedPct(r.yoy)}</dd>
        </div>
        {beside && beside.value != null && (
          <div>
            <dt>
              <Link href={seriesPath(locale, beside.id)}>
                {beside.obs_date > end
                  ? o.outlookLabel("USDA", beside.obs_date.slice(0, 4))
                  : nameOf(beside, locale)}
              </Link>
            </dt>
            <dd>
              <span className="num">{fmt(beside.value, beside.unit, locale)}</span>{" "}
              <span className="muted">{unitOf(beside.unit, locale)}</span>
            </dd>
          </div>
        )}
      </dl>
      <footer>
        <span>
          {periodLabel(r.obs_date, g, locale)}
          {r.published_on && (
            <span className="muted">
              {" · "}
              {o.released(shortDate(r.published_on), lagDays(r.obs_date, r.published_on))}
            </span>
          )}
        </span>
        {/* When the next value is due, or that it is later than any before
            it (docs/adr/0031): an expectation read off past releases. */}
        {next && (
          <span className={next.overdue ? "next-overdue" : "muted"}>
            {next.overdue
              ? o.nextOverdue(periodLabel(next.period, g, locale), next.by)
              : o.nextRelease(shortDate(next.usual))}
          </span>
        )}
      </footer>
    </article>
  );
}
