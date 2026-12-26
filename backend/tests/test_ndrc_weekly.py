"""发改委价格监测中心's weekly hog and corn report, parsed from real articles.

The fixture holds articles from the first backfill in bronze (docs/adr/0045),
each chosen for a way it would mislead a careless parser:

    2026-12-16  today's wording
    2026-12-02  posted again on 12-14, after the week that followed it
    2026-09-30  corn mistyped: 10.71 / 2.42 is 4.43 beside a true 4.46
    2025-08-20  the title and the unit run into the header's first cell
    2025-07-09  a 二元母猪价格 column first, and 「6. 27」 split across tags
    2023-06-28  titled 6月30日
    2022-01-05  the row prints its year
    2020-12-30  published the January after
    2019-06-12  posted twice, ten days apart, unchanged
    2019-04-17  titled 「2019年2019年4月17日」
    2017-09-20  the first one
"""

from __future__ import annotations

import copy
import datetime as dt
import json
from pathlib import Path

import pytest
import requests

from hogcycle.collectors import moa_weekly, ndrc_weekly
from hogcycle.collectors.failures import BLOCKED, STRUCTURE
from hogcycle.collectors.ndrc_weekly import (
    NdrcWeeklyAdapter,
    NdrcWeeklyFetchError,
    table_text,
)
from hogcycle.registry.loader import load_registry

FIXTURE = Path(__file__).parent / "fixtures" / "ndrc_weekly.json"
CONFIG = Path(__file__).resolve().parents[2] / "config" / "sources.yaml"
NOW = dt.datetime(2026, 12, 26, tzinfo=dt.UTC)
D = dt.date


@pytest.fixture(scope="module")
def spec():
    return load_registry(CONFIG)["hog_corn_ratio"]


@pytest.fixture
def payload():
    return json.loads(FIXTURE.read_text(encoding="utf-8"))


def read(spec, payload):
    return NdrcWeeklyAdapter().normalise(spec, payload, snapshot_id="f", fetched_at=NOW)


def only(payload, title_part):
    """The payload cut down to one article, to break in a test."""
    cut = copy.deepcopy(payload)
    cut["articles"] = [a for a in cut["articles"] if title_part in a["title"]]
    assert len(cut["articles"]) == 1, title_part
    return cut


def test_each_week_is_read_at_the_day_its_table_surveyed(spec, payload):
    assert [(o.obs_date, o.value, o.published_on) for o in read(spec, payload)] == [
        (D(2017, 9, 20), 8.26, D(2017, 9, 25)),
        (D(2019, 4, 17), 7.81, D(2019, 4, 19)),
        (D(2019, 6, 12), 7.76, D(2019, 6, 14)),  # not the copy of 06-24
        (D(2020, 12, 30), 13.18, D(2021, 1, 4)),
        (D(2022, 1, 5), 6.14, D(2022, 1, 10)),
        (D(2023, 6, 28), 4.98, D(2023, 7, 3)),  # the title says 30
        (D(2025, 7, 9), 6.27, D(2025, 7, 11)),
        (D(2025, 8, 20), 5.89, D(2025, 8, 22)),
        (D(2026, 9, 30), 4.46, D(2026, 10, 13)),
        (D(2026, 12, 2), 4.27, D(2026, 12, 14)),
        (D(2026, 12, 16), 4.19, D(2026, 12, 18)),
    ]


def test_every_row_is_the_primarys_and_says_when_it_was_public(spec, payload):
    obs = read(spec, payload)
    assert {o.source for o in obs} == {"ndrc_weekly:hog_corn:猪粮比价"}
    assert {o.granularity for o in obs} == {"weekly"}
    assert all(o.published_on is not None for o in obs)


def test_a_ratio_its_own_prices_contradict_is_refused(spec, payload):
    """4.19 mistyped as 4.91 is inside every plausible range. The two prices
    beside it are what give it away."""
    bad = only(payload, "2026年12月16日")
    bad["articles"][0]["text"] = bad["articles"][0]["text"].replace("4.19", "4.91")
    with pytest.raises(ValueError, match=r"4\.91 beside 9\.88 / 2\.36 = 4\.19"):
        read(spec, bad)


def test_last_weeks_table_under_this_weeks_title_is_refused(spec, payload):
    bad = only(payload, "2026年12月16日")
    bad["articles"][0]["title"] = "2026年12月23日全国生猪出场价格及主要批发市场玉米价格"
    with pytest.raises(ValueError, match="one of them is another week's"):
        read(spec, bad)


def test_a_renamed_column_names_what_it_saw(spec, payload):
    bad = only(payload, "2026年12月16日")
    bad["articles"][0]["text"] = bad["articles"][0]["text"].replace("猪粮比价", "猪粮比")
    with pytest.raises(KeyError, match="猪粮比'"):
        read(spec, bad)


def test_a_table_that_lost_its_row_is_refused(spec, payload):
    bad = only(payload, "2026年12月16日")
    lines = bad["articles"][0]["text"].split("\n")
    bad["articles"][0]["text"] = "\n".join(x for x in lines if not x.startswith("12月16日"))
    with pytest.raises(ValueError, match="the table changed"):
        read(spec, bad)


def test_cells_survive_the_markup():
    text = table_text(
        "<style>td{}</style><table><tr><td><p>日期</p></td>\r\n<td>猪粮<b>比价</b></td></tr>"
        "<tr><td>7&nbsp;月9日</td><td><span>6.</span> <span>27</span></td></tr></table>"
    )
    assert ndrc_weekly.rows(text) == [["日期", "猪粮比价"], ["7月9日", "6.27"]]


class Site:
    """The two JSON addresses, over a list of articles."""

    def __init__(
        self, titles: list[str], *, status: int = 200, code: int = 200, total: int = 0
    ) -> None:
        self.titles, self.status, self.code = titles, status, code
        self.total = total or len(titles)
        self.asked: list[str] = []
        self.headers: dict[str, str] = {}

    def get(self, url: str, timeout: int) -> requests.Response:
        self.asked.append(url)
        if "artPageByColumn" in url:
            data: object = [
                {"articleId": str(i), "articleTitle": t, "pubDate": "2026-12-18T14:20:37"}
                for i, t in enumerate(self.titles)
            ]
        else:
            data = {"pubDate": "2026-12-18 14:20:37", "articleContent": "<p>x</p>"}
        r = requests.Response()
        r.status_code, r.url = self.status, url
        body = {"code": self.code, "msg": "m", "data": data, "total": self.total}
        r._content = json.dumps(body).encode()
        return r


def fetch(monkeypatch, spec, site):
    monkeypatch.setattr(moa_weekly, "_MIN_INTERVAL_S", 0)
    monkeypatch.setattr(requests, "Session", lambda: site)
    return NdrcWeeklyAdapter(pages=3).fetch(spec)


def test_another_report_filed_in_the_column_is_not_fetched(monkeypatch, spec):
    site = Site(
        [
            "2023年8月第3周猪料、鸡料、蛋料比价",
            "2026年12月16日全国生猪出场价格及 主要批发市场 玉米价格",
        ]
    )
    got = fetch(monkeypatch, spec, site)
    assert [a["url"].rsplit("/", 1)[1] for a in got["articles"]] == ["1"]


def test_the_list_is_read_in_one_request_and_must_come_whole(monkeypatch, spec):
    """Asked page by page, articles posted together swap places between two
    requests: one is read twice and another never."""
    title = "2026年12月16日全国生猪出场价格及主要批发市场玉米价格"
    site = Site([title] * 3)
    fetch(monkeypatch, spec, site)
    assert [u for u in site.asked if "artPageByColumn" in u] == [
        f"{ndrc_weekly.API}/artPageByColumn/{ndrc_weekly.COLUMN}?pageNum=1&pageSize=30"
    ]
    with pytest.raises(NdrcWeeklyFetchError, match="got 3; the list no longer answers"):
        fetch(monkeypatch, spec, Site([title] * 3, total=458))


def test_a_refusal_is_blocked_and_an_error_inside_a_200_is_structure(monkeypatch, spec):
    with pytest.raises(requests.HTTPError):
        fetch(monkeypatch, spec, refused := Site(["x"], status=403))
    assert len(refused.asked) == 1
    with pytest.raises(NdrcWeeklyFetchError) as err:
        fetch(monkeypatch, spec, Site(["x"], code=500))
    assert err.value.kind == STRUCTURE != BLOCKED


def test_a_column_with_no_such_report_is_a_failure(monkeypatch, spec):
    with pytest.raises(NdrcWeeklyFetchError, match="no '主要批发市场玉米价格' article"):
        fetch(monkeypatch, spec, Site(["2023年8月第3周猪料、鸡料、蛋料比价"]))
