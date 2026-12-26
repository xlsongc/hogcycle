"""Write a file whole or not at all (docs/adr/0042).

A run can be killed at any line: the Mac sleeps, or restarts. Half a bronze
blob is worse than none, because its name is the hash of what it should hold
and nothing would ever write it again; half a parquet part breaks every read
of silver.
"""

from __future__ import annotations

import os
from collections.abc import Callable
from pathlib import Path


def replace_with(path: Path, write: Callable[[Path], object]) -> None:
    """Call `write` on a temporary neighbour of `path`, then rename it there.

    The name starts with a dot and ends in .tmp, so no reader's glob takes it
    for data and git ignores what a kill leaves behind."""
    tmp = path.with_name(f".{path.name}.tmp")
    write(tmp)
    os.replace(tmp, path)
