"""The 大商所 live-hog futures curve: what the market prices each coming
delivery month at, as of the latest settle (docs/adr/0035).

Every other series here measures what happened. This one is a price people
pay to take a view on what will, which makes it the only forward-looking
number the site can show without making one up. It is the market's
expectation, never ours, and it is kept off the wall like the equities.

The exchange's own endpoint refuses this network, so the settles come from
Sina's copy, one request per contract. A contract is listed for about a
year before its delivery month, in odd months, so each run asks for the
odd months from this one onward. Which of them are listed is told by their
places, never by akshare's error text, which changed twice in three weeks
(docs/adr/0042): listed contracts are one unbroken run of months, and from
this month on there are always at least as many as contract months in a year.

Every settle is one observation: obs_date is the end of the contract's
delivery month, the value that day's settle, and `published_on` its trading
day. Each trading day is a new print of the same period, and Sina serves a
contract's whole life, so silver holds the curve as it stood on every day
since the contract listed, not only the days it was collected. That history
is what lets the market be checked: what it priced a month at, months
ahead, against where the contract finished (gold/market.py).

A daily run also asks for the contract that expired last (`back`), so a gap
over a month end does not lose its final days. A backfill goes further; Sina
still serves every contract back to LH2109, the first.
"""

from __future__ import annotations

import datetime as dt
import logging
import socket
from collections.abc import Callable
from typing import Any

from ..contracts.schema import Observation
from ..registry.spec import IndicatorSpec
from .akshare import _TIMEOUT_S, _throttle

log = logging.getLogger("hogcycle")

def _month_end(year: int, month: int) -> dt.date:
    return dt.date(year + month // 12, month % 12 + 1, 1) - dt.timedelta(days=1)


def _months_before(day: dt.date, n: int) -> dt.date:
    total = day.year * 12 + day.month - 1 - n
    return dt.date(total // 12, total % 12 + 1, 1)


def contracts_from(
    today: dt.date, product: str, months: list[int], ahead: int
) -> list[tuple[str, int, int]]:
    """The contract codes worth asking for: `months` of the year, from this
    month for `ahead` months. LH2701 is January 2027."""
    out = []
    for k in range(ahead + 1):
        total = today.year * 12 + today.month - 1 + k
        y, m = total // 12, total % 12 + 1
        if m in months:
            out.append((f"{product}{y % 100:02d}{m:02d}", y, m))
    return out


def check_unbroken(
    asked: list[str], answered: set[str], from_code: str, at_least: int
) -> None:
    """Raise if a contract that must be listed did not answer: one between two
    that did, or any that leaves fewer than `at_least` from `from_code` on."""
    live = [c for c in asked if c in answered and c >= from_code]
    last = max(answered, default="")
    holes = [c for c in asked if c not in answered and min(answered, default="") < c < last]
    if not holes and len(live) >= at_least:
        return
    silent = [c for c in asked if c not in answered]
    raise ValueError(
        f"no answer for {', '.join(holes or silent)}: {len(live)} contracts from "
        f"{from_code} on answered ({', '.join(live) or 'none'}), and at least "
        f"{at_least} in an unbroken run are always listed"
    )


class FuturesCurveAdapter:
    name = "futures_curve"

    def __init__(
        self,
        today: Callable[[], dt.date] = dt.date.today,
        ahead: int = 14,
        back: int = 0,
    ):
        self.today = today
        self.ahead = ahead
        self.back = back

    def fetch(self, spec: IndicatorSpec) -> Any:
        import akshare as ak

        product = spec.call["product"]
        months = list(spec.call.get("months", [1, 3, 5, 7, 9, 11]))
        curve: dict[str, Any] = {}
        previous = socket.getdefaulttimeout()
        socket.setdefaulttimeout(_TIMEOUT_S)
        try:
            start = _months_before(self.today(), self.back)
            span = self.ahead + self.back
            asked = [c for c, _, _ in contracts_from(start, product, months, span)]
            for code in asked:
                _throttle()
                try:
                    df = ak.futures_zh_daily_sina(symbol=code)
                except (ValueError, KeyError) as exc:
                    # An answer with no table in it. Whether that is allowed
                    # depends on the contracts around it, checked below.
                    log.info("%s: %s has no data: %s", spec.id, code, exc)
                    continue
                curve[code] = {
                    "columns": [str(c) for c in df.columns],
                    "records": df.astype(object).where(df.notna(), None).to_dict("records"),
                }
        finally:
            socket.setdefaulttimeout(previous)
        today = self.today()
        this_month = f"{product}{today:%y%m}"
        check_unbroken(asked, set(curve), this_month, at_least=len(months))
        return {"product": product, "contracts": curve}

    def shape(self, payload: Any) -> frozenset[str]:
        """The columns of the contracts' tables (ADR-0032). Not the contract
        codes: those roll every two months by design."""
        cols: set[str] = set()
        for table in payload["contracts"].values():
            cols |= set(table["columns"])
        return frozenset(cols)

    def normalise(
        self,
        spec: IndicatorSpec,
        payload: Any,
        *,
        snapshot_id: str,
        fetched_at: dt.datetime,
    ) -> list[Observation]:
        date_col, value_col = spec.extract.period, spec.extract.value
        product = payload["product"]
        out: list[Observation] = []
        for code, table in sorted(payload["contracts"].items()):
            for col in (date_col, value_col):
                if col not in table["columns"]:
                    raise KeyError(
                        f"{spec.id}: {code} has no column {col!r} in {table['columns']}"
                    )
            yymm = code.removeprefix(product)
            delivery = _month_end(2000 + int(yymm[:2]), int(yymm[2:]))
            for r in table["records"]:
                value = r.get(value_col)
                if value is None:
                    continue
                # A day Sina has no settle for is written 0 where the config
                # says so: that day did not print, so it is not a price of 0
                # and not a blank that would supersede the day before.
                if spec.zero_is_null and float(value) == 0:
                    continue
                out.append(
                    Observation(
                        indicator=spec.id,
                        obs_date=delivery,
                        value=float(value),
                        unit=spec.unit,
                        granularity="monthly",
                        source=spec.source,
                        snapshot_id=snapshot_id,
                        fetched_at=fetched_at,
                        published_on=dt.date.fromisoformat(str(r[date_col])[:10]),
                    )
                )
        return out
