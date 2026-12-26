"""Adapter over 国家发展改革委价格监测中心 — the weekly hog and corn price report.

    https://www.jgjcndrc.org.cn/list?clmId=1832298113994649601&sclmId=1836667772799598593

「YYYY年M月D日全国生猪出场价格及主要批发市场玉米价格」: one small table a week,
surveyed on Wednesdays, back to 2017-09-20. Its 猪粮比价 is the caliber the
5:1 line is defined on. It used to arrive through 玄田's copy, which froze on
2026-08-19; the two agree on all 309 weeks they share (docs/adr/0045).

The site's pages are drawn from two JSON addresses, and this reads the same:

    /prod-api/portal/artPageByColumn/<column>?pageNum=1&pageSize=20
    /prod-api/portal/article/<id>

The table, with 二元母猪价格 in some weeks and not in others, which is why a
column is found by its name and never by its place:

    日期              生猪价格  玉米价格  猪粮比价
    12月16日          9.88      2.36      4.19
    比12月9日涨跌     0.61%     0.85%     -0.24%
"""

from __future__ import annotations

import datetime as dt
import html
import json
import re
from typing import Any

from ..contracts.schema import Observation
from ..registry.spec import IndicatorSpec
from .failures import STRUCTURE, CollectFailure, classify, worst
from .moa_weekly import _HEADERS, _get, plain, released

SITE = "https://www.jgjcndrc.org.cn"
API = f"{SITE}/prod-api/portal"
COLUMN = "1836667772799598593"

# Three feed-ratio reports are filed in this column by mistake. Titles carry
# stray spaces, so they are compared without any.
TITLE = "主要批发市场玉米价格"

_PER_PAGE = 10

_DAY = re.compile(r"(\d{4})年(\d{1,2})月(\d{1,2})日")
_ROW_DAY = re.compile(r"(?:\d{4}年)?(\d{1,2})月(\d{1,2})日")
_NUMBER = re.compile(r"\d+(?:\.\d+)?")

# Titles are mistyped by up to two days; the table is what was surveyed. A
# table left over from the week before would sit exactly seven days off.
MAX_TITLE_GAP_DAYS = 3

# The ratio is printed beside the prices it divides. Rounding explains 0.2%
# and one mistyped corn price 0.8%; beyond this, the number is not the ratio.
MAX_MISFIT = 0.02

# Two days at the median. The longest is 48, when the site stood still in the
# summer of 2026 and posted seven weeks together. About twice that is the
# tripwire for a day put in the wrong year.
MAX_RELEASE_LAG_DAYS = 100


class NdrcWeeklyFetchError(CollectFailure):
    """No article of the weekly report could be read at all."""


def _answer(session: Any, url: str) -> dict[str, Any]:
    """One JSON answer. The site reports its own errors inside a 200."""
    body = json.loads(_get(session, url))
    if body.get("code") != 200 or not body.get("data"):
        raise NdrcWeeklyFetchError(
            STRUCTURE, f"{url} answered code={body.get('code')!r} msg={body.get('msg')!r}"
        )
    return body


class NdrcWeeklyAdapter:
    """Reads the newest `pages` tens of articles, and every one of them that is
    this report. 46 tens were the whole list in December 2026.
    """

    name = "ndrc_weekly"

    def __init__(self, pages: int = 2) -> None:
        if pages < 1:
            raise ValueError("pages must be >= 1")
        self.pages = pages

    def fetch(self, spec: IndicatorSpec) -> Any:
        import requests

        session = requests.Session()
        session.headers.update(_HEADERS)

        # One request for the whole window, not one per page. Articles posted
        # together have no fixed order between two requests: read page by
        # page, the backfill got 2026-08-12 twice and 2026-07-22 never.
        size = self.pages * _PER_PAGE
        url = f"{API}/artPageByColumn/{COLUMN}?pageNum=1&pageSize={size}"
        answer = _answer(session, url)
        listed: list[dict[str, Any]] = answer["data"]
        if len(listed) < min(size, int(answer["total"])):
            raise NdrcWeeklyFetchError(
                STRUCTURE,
                f"{spec.id}: asked {url} for {size} of {answer['total']} articles and "
                f"got {len(listed)}; the list no longer answers in one piece",
            )

        articles: list[dict[str, Any]] = []
        skipped: list[dict[str, str]] = []
        kinds: list[str] = []
        for item in listed:
            if TITLE not in plain(item["articleTitle"]):
                continue
            url = f"{API}/article/{item['articleId']}"
            try:
                art = _answer(session, url)["data"]
            except Exception as exc:
                skipped.append({"url": url, "why": f"{type(exc).__name__}: {exc}"[:160]})
                kinds.append(classify(exc))
                continue
            articles.append(
                {
                    "url": url,
                    "title": item["articleTitle"].strip(),
                    "listed": item["pubDate"][:10],
                    "pubdate": (art.get("pubDate") or "")[:10] or None,
                    "text": table_text(art.get("articleContent") or ""),
                }
            )
        if not articles:
            raise NdrcWeeklyFetchError(
                worst(kinds),
                f"{spec.id}: no {TITLE!r} article among the newest {len(listed)}. "
                f"Skipped: {skipped}",
            )
        return {"articles": articles, "skipped": skipped}

    def shape(self, payload: Any) -> frozenset[str]:
        """The columns the tables print (ADR-0032)."""
        return frozenset(
            name
            for art in payload["articles"]
            for row in rows(art["text"])
            if row[0].endswith("日期")
            for name in row[1:]
        )

    def normalise(
        self,
        spec: IndicatorSpec,
        payload: Any,
        *,
        snapshot_id: str,
        fetched_at: dt.datetime,
    ) -> list[Observation]:
        # One row per release of a value, as for the ministry's weekly
        # reports: several weeks were posted two to four times unchanged.
        found: dict[dt.date, list[Observation]] = {}
        for art in sorted(payload["articles"], key=released):
            where = art["url"]
            published_on = released(art)
            obs_date, cells = reading(art, published_on)
            name = spec.extract.value
            if name not in cells:
                raise KeyError(f"{spec.id}: no column {name!r} in {sorted(cells)}, {where}")
            check_ratio(cells, where)
            obs = Observation(
                indicator=spec.id,
                obs_date=obs_date,
                value=cells[name],
                unit=spec.unit,
                granularity="weekly",
                source=spec.source,
                snapshot_id=snapshot_id,
                fetched_at=fetched_at,
                published_on=published_on,
            )
            prints = found.setdefault(obs_date, [])
            if prints and prints[-1].value == obs.value:
                continue
            prints.append(obs)
        return [o for d in sorted(found) for o in found[d]]


def table_text(fragment: str) -> str:
    """An article's table as text, cells split by tabs and rows by lines:
    what bronze stores. The markup is ten times the size of what it says."""
    fragment = re.sub(r"<(style|script)\b.*?</\1>", "", fragment, flags=re.S | re.I)
    fragment = re.sub(r"[\r\n\t]+", " ", fragment)
    fragment = re.sub(r"</t[dh]>", "\t", fragment, flags=re.I)
    fragment = re.sub(r"</tr>", "\n", fragment, flags=re.I)
    text = html.unescape(re.sub(r"<[^>]+>", "", fragment))
    lines = (re.sub(r"[ 　\xa0]+", " ", line).strip(" ") for line in text.split("\n"))
    return "\n".join(line for line in lines if line.strip())


def rows(text: str) -> list[list[str]]:
    """The table's rows with every space removed, because the page splits a
    number across tags (「2. 30」). Lines outside the table have one cell."""
    return [[plain(c) for c in line.rstrip("\t").split("\t")] for line in text.split("\n")]


def reading(art: dict[str, Any], published_on: dt.date) -> tuple[dt.date, dict[str, float]]:
    """The day surveyed and that day's prices by column name."""
    where = art["url"]
    table = rows(art["text"])
    # The caption can run into the header's first cell, so it ends in 日期.
    heads = [r for r in table if len(r) > 1 and r[0].endswith("日期")]
    days = [r for r in table if len(r) > 1 and _ROW_DAY.fullmatch(r[0])]
    if len(heads) != 1 or len(days) != 1 or len(heads[0]) != len(days[0]):
        raise ValueError(
            f"{where}: expected one header and one dated row of the same width, got "
            f"{heads} and {days}; the table changed"
        )
    head, row = heads[0], days[0]

    # The row prints a year only in the first week of one, so it is the
    # publication's, unless that would put the survey after it.
    month, day = map(int, _ROW_DAY.fullmatch(row[0]).groups())  # type: ignore[union-attr]
    obs_date = dt.date(published_on.year, month, day)
    if obs_date > published_on:
        obs_date = dt.date(published_on.year - 1, month, day)
    lag = (published_on - obs_date).days
    if lag > MAX_RELEASE_LAG_DAYS:
        raise ValueError(
            f"{where} is dated {published_on} but surveys {obs_date} ({lag} days); "
            f"expected at most {MAX_RELEASE_LAG_DAYS}"
        )
    titled = _DAY.search(plain(art["title"]))
    if titled is None:
        raise ValueError(f"{where}: no day in the title {art['title']!r}")
    gap = abs((dt.date(*map(int, titled.groups())) - obs_date).days)
    if gap > MAX_TITLE_GAP_DAYS:
        raise ValueError(
            f"{where} is titled {titled.group(0)} but its table is for {obs_date}; "
            "one of them is another week's"
        )

    cells: dict[str, float] = {}
    for name, cell in zip(head[1:], row[1:], strict=True):
        if not _NUMBER.fullmatch(cell):
            raise ValueError(f"{where}: {name} reads {cell!r}, which is not a number")
        cells[name] = float(cell)
    return obs_date, cells


def check_ratio(cells: dict[str, float], where: str) -> None:
    """猪粮比价 against the two prices it is printed beside. The printed ratio
    is what is kept; this only refuses one that cannot be theirs."""
    try:
        hog, corn, ratio = cells["生猪价格"], cells["玉米价格"], cells["猪粮比价"]
    except KeyError as exc:
        raise KeyError(f"{where}: no column {exc} in {sorted(cells)}") from None
    if abs(hog / corn - ratio) > MAX_MISFIT * ratio:
        raise ValueError(
            f"{where} prints 猪粮比价 {ratio} beside {hog} / {corn} = {hog / corn:.2f}"
        )
