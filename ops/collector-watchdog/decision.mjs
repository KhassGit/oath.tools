const minute = 60_000;
const staleAfter = 20 * minute;
const active = new Set(['queued','in_progress','requested','waiting','pending']);
const settled = new Set(['completed']);
const zone = /(?:Z|[+-]\d\d:\d\d)$/;
const stamp = (value) => typeof value === 'string' && zone.test(value) ? Date.parse(value) : NaN;

// A dry-run backup never queries the game API or writes prices. Only the
// existing collector should read and validate an actual market snapshot.
export function backupDecision({ now, states, runs, lastClaim = null }) {
  if (!Number.isFinite(now) || !Array.isArray(states) || !states.length || !Array.isArray(runs))
    return 'unknown';
  if (runs.some((row) => active.has(row?.status))) return 'busy';
  if (runs.some((row) => !settled.has(row?.status) || !Number.isFinite(stamp(row.created_at))))
    return 'unknown';
  if (runs.some((row) => stamp(row.created_at) > now - staleAfter)) return 'recent-run';
  if (lastClaim !== null) {
    if (!Number.isFinite(lastClaim) || lastClaim > now) return 'unknown';
    if (now - lastClaim < staleAfter) return 'already-claimed';
  }
  const leagues = new Set();
  for (const row of states) {
    const { league, state } = row ?? {};
    if (!/^[a-z0-9]+-(sc|hc)-trade$/.test(league ?? '') || !state || state.schema !== 1 || state.league !== league || leagues.has(league))
      return 'unknown';
    leagues.add(league);
    const attempt = stamp(state.attemptAt), next = stamp(state.notBefore);
    if (!Number.isFinite(attempt) || !Number.isFinite(next) || attempt > now || next < attempt + 5 * minute)
      return 'unknown';
    if (next > now) return 'cooldown';
  }
  if (states.some(({ state }) => now - stamp(state.attemptAt) >= staleAfter))
    return 'eligible';
  return 'fresh';
}
