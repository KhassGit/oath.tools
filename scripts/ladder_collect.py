"""Collect primary rankings, and reuse optional simulator reads for the archive."""

import argparse
import shutil
from pathlib import Path

from ladder_index import index
from ladder_sim import simulate


def collect(folder, league, *, checkpoint=False):
    print(f"Indexing {league}", flush=True)
    capture = index(folder, league)
    if checkpoint:
        folder = Path(folder)
        primary = folder / "ladder-primary.json"
        temp = primary.with_suffix(".tmp")
        shutil.copyfile(folder / "ladder.json", temp)
        temp.replace(primary)
    print(f"Simulating {league}", flush=True)
    try:
        simulate(folder, archive_capture=capture)
    # Preserve the old process boundary: any optional simulation failure
    # must leave the primary ranking and completed archive writes publishable.
    except Exception as error:  # noqa: BLE001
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
