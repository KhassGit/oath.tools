"""Collect primary rankings, and reuse optional simulator reads for the archive."""

import sys

from ladder_index import index
from ladder_sim import simulate


def collect(folder, league):
    capture = index(folder, league)
    try:
        simulate(folder, archive_capture=capture)
    # Preserve the old process boundary: any optional simulation failure
    # must leave the primary ranking and completed archive writes publishable.
    except Exception as error:  # noqa: BLE001
        print(
            f"::warning::Could not refresh simulated rankings for {league}: {type(error).__name__}"
        )


if __name__ == "__main__":
    collect(*sys.argv[1:])
