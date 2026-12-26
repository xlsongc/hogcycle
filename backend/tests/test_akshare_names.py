"""Every akshare function the config names exists in the pinned version.

akshare renamed two in November 2026 and eight series stopped (docs/adr/0042).
This is what makes a version bump fail in review instead of in the collector.
"""

from __future__ import annotations

import inspect
from pathlib import Path

import pytest

from hogcycle.collectors.akshare import RENAMED
from hogcycle.registry.loader import load_registry

CONFIG = Path(__file__).resolve().parents[2] / "config" / "sources.yaml"
SPECS = [s for s in load_registry(CONFIG) if s.adapter == "akshare"]


@pytest.mark.parametrize("spec", SPECS, ids=lambda s: s.id)
def test_the_function_exists_and_takes_what_the_config_passes(spec):
    import akshare as ak

    name = spec.call["fn"]
    fn = getattr(ak, RENAMED.get(name, name), None)
    assert callable(fn), f"akshare {ak.__version__} has no {name}"
    inspect.signature(fn).bind(**{k: v for k, v in spec.call.items() if k != "fn"})


def test_a_rename_keeps_the_series_provenance():
    """`source` keys a series' older snapshots; a new name would orphan them."""
    muyuan = next(s for s in SPECS if s.id == "eq_muyuan")
    assert muyuan.source.startswith("akshare:stock_zh_a_daily:sz002714")
