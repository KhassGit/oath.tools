"""Collect primary rankings, and reuse optional simulator reads for the archive."""

import argparse
import json
import shutil
import threading
from pathlib import Path

from ladder_index import index
from ladder_sim import simulate


class ProfileCache:
    """Keep only a bounded set of public envelopes for the same collection."""

    def __init__(self):
        self.by_path = {}
        self.bytes = 0
        self.lock = threading.Lock()

    def remember(self, path, profile):
        with self.lock:
            if path in self.by_path or len(self.by_path) >= 256:
                return
            size = len(json.dumps(profile).encode())
            if self.bytes + size <= 32 * 1024 * 1024:
                self.by_path[path] = profile
                self.bytes += size


def collect(folder, league, *, checkpoint=False):
    profiles = ProfileCache()
    print(f"Indexing {league}", flush=True)
    capture = index(folder, league, remember_profile=profiles.remember)
    if checkpoint:
        folder = Path(folder)
        primary = folder / "ladder-primary.json"
        temp = primary.with_suffix(".tmp")
        shutil.copyfile(folder / "ladder.json", temp)
        temp.replace(primary)
    print(f"Simulating {league}", flush=True)
    partial = folder / "ladder-sim-checkpoint.json" if checkpoint else None
    try:
        simulate(
            folder,
            archive_capture=capture,
            profiles_by_path=profiles.by_path,
            partial_path=partial,
        )
    # Preserve the old process boundary: any optional simulation failure
    # must leave the primary ranking and completed archive writes publishable.
    except Exception as error:  # noqa: BLE001
        if partial is not None and partial.is_file():
            partial.replace(folder / "ladder.json")
        print(
            f"::warning::Could not refresh simulated rankings for {league}: {type(error).__name__}"
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder")
    parser.add_argument("league")
    parser.add_argument("--checkpoint", action="store_true")
    args = parser.parse_args()
    collect(args.folder, args.league, checkpoint=args.checkpoint)
