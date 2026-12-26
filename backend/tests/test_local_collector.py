"""scripts/local-collector/collect.sh, run for real against a local remote.

The run of 2026-11-09 was killed before its commit, and the dirty tree it
left stopped the next 47 (docs/adr/0042).
"""

from __future__ import annotations

import os
import shutil
import subprocess
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[2] / "scripts/local-collector/collect.sh"

pytestmark = pytest.mark.skipif(shutil.which("git") is None, reason="needs git")


def git(cwd: Path, *args: str) -> str:
    return subprocess.run(
        ["git", "-c", "user.name=t", "-c", "user.email=t@example.com", *args],
        cwd=cwd, check=True, capture_output=True, text=True,
    ).stdout


@pytest.fixture
def world(tmp_path):
    """A remote, the collector's clone of it, and a `hogcycle` that writes one
    line of data per run."""
    remote, seed, clone = tmp_path / "remote.git", tmp_path / "seed", tmp_path / "clone"
    git(tmp_path, "init", "--quiet", "--bare", "--initial-branch=main", str(remote))
    git(tmp_path, "clone", "--quiet", str(remote), str(seed))
    git(seed, "checkout", "--quiet", "-B", "main")
    (seed / "data").mkdir()
    (seed / "data/manifest").write_text("day 1\n")
    (seed / "backend").mkdir()
    (seed / "backend/pyproject.toml").write_text("")
    (seed / ".gitignore").write_text(".venv/\ndata/**/.*.tmp\n")
    git(seed, "add", ".")
    git(seed, "commit", "--quiet", "-m", "seed")
    git(seed, "push", "--quiet", "origin", "main")
    git(tmp_path, "clone", "--quiet", str(remote), str(clone))
    fake = clone / ".venv/bin/hogcycle"
    fake.parent.mkdir(parents=True)
    fake.write_text("#!/bin/bash\necho collected >> data/today\n")
    fake.chmod(0o755)
    (clone / ".venv/.installed").touch()
    return seed, clone


def collect(remote: Path, clone: Path) -> subprocess.CompletedProcess:
    # A machine with no git identity, as GitHub's runner is.
    nobody = clone.parent / "gitconfig"
    nobody.write_text("[user]\n\tuseConfigOnly = true\n")
    env = os.environ | {
        "GIT_CONFIG_GLOBAL": str(nobody),
        "HOGCYCLE_REPO": str(remote),
        "HOGCYCLE_COLLECTOR_HOME": str(clone),
        "HOGCYCLE_AWAKE": "1",
        "HOGCYCLE_PYTHON": shutil.which("python3") or "python3",
    }
    return subprocess.run(
        ["bash", str(SCRIPT)], env=env, capture_output=True, text=True, timeout=60
    )


def test_what_a_killed_run_left_is_committed_and_the_day_is_collected(world, tmp_path):
    seed, clone = world
    # Killed between its fetches and its commit, while the remote moved on.
    (clone / "data/manifest").write_text("day 1\nday 2, never committed\n")
    (clone / "data/blob").write_text("bronze nobody can fetch again")
    (clone / "data/.half.json.tmp").write_text("half a file")
    (seed / "data/other").write_text("the GitHub run's\n")
    git(seed, "add", ".")
    git(seed, "commit", "--quiet", "-m", "data: github")
    git(seed, "push", "--quiet", "origin", "main")

    done = collect(tmp_path / "remote.git", clone)

    assert done.returncode == 0, done.stdout + done.stderr
    git(seed, "pull", "--quiet", "origin", "main")
    assert (seed / "data/manifest").read_text().endswith("never committed\n")
    assert (seed / "data/blob").exists()
    assert (seed / "data/today").read_text() == "collected\n"
    assert not (seed / "data/.half.json.tmp").exists()
    assert "left by an interrupted run" in git(seed, "log", "--format=%s")
    assert git(clone, "status", "--porcelain") == ""


def test_a_quiet_day_commits_nothing(world, tmp_path):
    _, clone = world
    (clone / ".venv/bin/hogcycle").write_text("#!/bin/bash\ntrue\n")
    done = collect(tmp_path / "remote.git", clone)
    assert done.returncode == 0 and "no change today" in done.stdout
    assert git(clone, "rev-list", "--count", "HEAD").strip() == "1"


def test_a_commit_that_could_not_be_pushed_goes_out_on_the_next_quiet_day(world, tmp_path):
    seed, clone = world
    (clone / ".venv/bin/hogcycle").write_text("#!/bin/bash\ntrue\n")
    (clone / "data/late").write_text("yesterday's\n")
    git(clone, "add", "data/late")
    git(clone, "commit", "--quiet", "-m", "data: yesterday (local)")
    done = collect(tmp_path / "remote.git", clone)
    assert done.returncode == 0 and "pushed" in done.stdout
    git(seed, "pull", "--quiet", "origin", "main")
    assert (seed / "data/late").exists()


def test_the_version_on_main_is_the_one_that_runs(world, tmp_path):
    seed, clone = world
    script = seed / "scripts/local-collector/collect.sh"
    script.parent.mkdir(parents=True)
    script.write_text("#!/bin/bash\necho the fixed one\n")
    git(seed, "add", ".")
    git(seed, "commit", "--quiet", "-m", "fix")
    git(seed, "push", "--quiet", "origin", "main")
    done = collect(tmp_path / "remote.git", clone)
    assert done.returncode == 0 and done.stdout.endswith("the fixed one\n")
