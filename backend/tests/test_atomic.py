"""A killed write leaves no file, not half of one (docs/adr/0042)."""

from __future__ import annotations

import datetime as dt
from pathlib import Path

import pytest

from hogcycle.storage.bronze import BronzeStore

NOW = dt.datetime(2026, 12, 26, tzinfo=dt.UTC)


def test_a_blob_killed_halfway_is_written_again_by_the_next_run(tmp_path, monkeypatch):
    bronze = BronzeStore(tmp_path)
    whole = Path.write_bytes

    def killed(self, data):
        whole(self, data[: len(data) // 2])
        raise KeyboardInterrupt

    monkeypatch.setattr(Path, "write_bytes", killed)
    with pytest.raises(KeyboardInterrupt):
        bronze.write("x", {"v": 1}, fetched_at=NOW, source="s")
    monkeypatch.undo()
    assert bronze.history("x") == [] and not list(tmp_path.rglob("*.json"))

    snap = bronze.write("x", {"v": 1}, fetched_at=NOW, source="s")
    assert snap.is_new and bronze.read("x", snap.snapshot_id) == {"v": 1}
