"""Recently missing asks, not evidence of a sale or a seller's action."""

from datetime import UTC, datetime, timedelta

RETENTION = timedelta(minutes=30)
MAX_SNAPSHOT_GAP = timedelta(minutes=12)
MAX_RECENT_LOTS = 512


def snapshot_time(snapshot):
    try:
        instant = datetime.fromisoformat(snapshot[0])
        return instant if instant.utcoffset() is not None else None
    except (IndexError, TypeError, ValueError):
        return None


def indexed_rows(snapshot):
    return {
        row[9][0]: row
        for row in snapshot[1]
        if len(row) > 9 and row[9] and isinstance(row[9][0], str) and row[9][0]
    }


class RecentMarketLots:
    def __init__(self):
        self._lots = {}
        self._scope = None

    def observe(self, previous, current, now=None):
        """Compare complete consecutive generations of the same public league."""
        now = now or datetime.now(UTC)
        scope = tuple(current[3:5])
        if len(scope) != 2 or not scope[0] or current[2] is not False:
            self._lots.clear()
            self._scope = None
            return
        if self._scope != scope:
            self._lots.clear()
            self._scope = scope

        first = snapshot_time(previous)
        latest = snapshot_time(current)
        if latest is None or latest > now + timedelta(minutes=1):
            self._lots.clear()
            self._scope = None
            return
        if first is not None and latest < first:
            return

        present = indexed_rows(current)
        self._lots = {
            key: (row, seen)
            for key, (row, seen) in self._lots.items()
            if key not in present and now - seen < RETENTION
        }
        if (
            tuple(previous[3:5]) != scope
            or previous[2] is not False
            or first is None
            or latest <= first
            or latest - first > MAX_SNAPSHOT_GAP
            or now - latest >= RETENTION
        ):
            return
        for key, row in indexed_rows(previous).items():
            if key not in present:
                self._lots.setdefault(key, (row, latest))
        if len(self._lots) > MAX_RECENT_LOTS:
            self._lots = dict(list(self._lots.items())[-MAX_RECENT_LOTS:])

    def visible(self, now=None):
        now = now or datetime.now(UTC)
        return [
            (row, seen.isoformat())
            for row, seen in reversed(self._lots.values())
            if now - seen < RETENTION
        ]
