const minute = 60_000;
const hour = 60 * minute;
const scheduledMinute = 55;
const grace = 15 * minute;
const freshnessSlack = 10 * minute;
const root = 'https://api.playbrokenoath.com/v1/';
const leagueId = /^[a-z0-9][a-z0-9-]{0,40}-(?:sc|hc)-trade$/;
const bootstrap = Symbol('first-publication');
const active = new Set(['queued', 'in_progress', 'requested', 'waiting', 'pending']);
const stamp = (value) => typeof value === 'string' && /(?:Z|[+-]\d\d:\d\d)$/.test(value) ? Date.parse(value) : NaN;

export function dueSlot(now) {
  return Math.floor((now - grace - scheduledMinute * minute) / hour) * hour + scheduledMinute * minute;
}

// Match the native Ladder workflow's active trade window. SSF and ended
// leagues aren't maintained by that workflow.
export function activeTradeLeagues(directory, now) {
  if (!Array.isArray(directory?.leagues) || directory.leagues.length > 200) return null;
  const ids = [];
  for (const row of directory.leagues) {
    if (row?.trade !== true) continue;
    const begins = stamp(row.starts_at), ends = stamp(row.ends_at);
    if (!Number.isFinite(begins) || !Number.isFinite(ends) || begins >= ends) return null;
    if (begins > now || ends <= now) continue;
    if (!leagueId.test(row.id ?? '') || ids.includes(row.id) || ids.length >= 8) return null;
    ids.push(row.id);
  }
  return ids.sort();
}

function ladderDecision(now, slot, official, leagues, published, marketRuns, ladderRuns) {
  if (!Array.isArray(official?.leagues) || !leagues.every((id) => official.leagues.includes(id)))
    return 'unknown-leagues';
  const upstream = stamp(official.ladder_updated_at);
  if (!Number.isFinite(upstream) || upstream > now) return 'unknown-upstream';
  if (!leagues.every((id) => published[id] === bootstrap ||
    (Number.isFinite(stamp(published[id])) && stamp(published[id]) <= now)))
    return 'unknown-publication';
  const stale = leagues.filter((id) =>
    published[id] === bootstrap || stamp(published[id]) < slot - freshnessSlack);
  if (!stale.length) return 'fresh';
  if (marketRuns.some((r) => active.has(r?.status)) || ladderRuns.some((r) => active.has(r?.status)))
    return 'busy';
  if (ladderRuns.some((r) => r?.status !== 'completed' || !Number.isFinite(stamp(r.created_at))))
    return 'unknown-runs';
  if (stale.some((id) => published[id] !== bootstrap && upstream <= stamp(published[id])) ||
      upstream < slot - freshnessSlack)
    return 'upstream-unchanged';
  return 'eligible';
}

async function readJson(fetcher, url, maxBytes, missing = undefined) {
  const r = await fetcher(url, { redirect: 'error', signal: AbortSignal.timeout(8_000) });
  if (r.status === 404 && missing === bootstrap) {
    await r.body?.cancel();
    return missing;
  }
  if (!r.ok || !r.body) throw Error('ladder-source-' + r.status);
  const reader = r.body.getReader(), chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw Error('ladder-source-too-large');
      chunks.push(value);
    }
  } finally { await reader.cancel().catch(() => {}); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder().decode(bytes));
}

export async function publishedLadder(fetcher, revision, league) {
  if (!leagueId.test(league) || !/^[0-9a-f]{40}$/.test(revision)) throw Error('ladder-source-path');
  const data = await readJson(fetcher, 'https://raw.githubusercontent.com/KhassGit/oath.tools/' +
    revision + '/ladders/' + league + '/ladder.json', 12_000_000, bootstrap);
  if (data === bootstrap) return bootstrap;
  // Early snapshots do not have a league header. The fixed path still identifies
  // the source; when the producer supplies a header it cannot contradict it.
  if ((data.league != null && data.league !== league) || !Array.isArray(data.heroes))
    throw Error('ladder-publication-shape');
  return data.time;
}

export async function ladderTick(env, lease, client, { now = Date.now, fetcher = fetch } = {}) {
  const mode = env.LADDER_RESERVE_MODE;
  if (mode !== 'observe' && mode !== 'dispatch') return 'disabled';
  const started = now(), slot = dueSlot(started);
  if (!Number.isSafeInteger(slot)) return 'unknown-clock';
  const lastSlot = await lease.lastClaim();
  if (lastSlot !== null && (!Number.isSafeInteger(lastSlot) || lastSlot >= slot))
    return 'already-claimed';
  const [revision, official, directory, market, ladder] = await Promise.all([
    client.head(), readJson(fetcher, root + 'version.json', 250_000),
    readJson(fetcher, root + 'leagues.json', 250_000),
    client.runs('market.yml'), client.runs('ladder.yml'),
  ]);
  if ([...market, ...ladder].some((r) => active.has(r?.status))) return 'busy';
  const leagues = activeTradeLeagues(directory, started);
  if (!leagues) return 'unknown-leagues';
  if (!leagues.length) return 'no-active-trade';
  if (!Array.isArray(official?.leagues) || !leagues.every((id) => official.leagues.includes(id)))
    return 'unknown-leagues';
  // Keep the memory footprint bounded during a league overlap.
  const times = Object.create(null);
  for (const league of leagues) times[league] = await publishedLadder(fetcher, revision, league);
  const decision = ladderDecision(started, slot, official, leagues, times, market, ladder);
  if (decision === 'eligible') {
    for (const league of leagues.filter((id) => times[id] === bootstrap)) {
      // Only a missing exact file is bootstrap. Verify that the new league's
      // own official endpoint already has a current standings generation.
      const source = await readJson(fetcher, root + 'ladder/' + league + '.json', 4_000_000);
      const time = stamp(source.generated_at);
      if (source.league !== league || !Array.isArray(source.heroes) ||
          !Number.isFinite(time) || time > now() || time < slot - freshnessSlack)
        return 'bootstrap-upstream-unready';
    }
  }
  if (decision === 'fresh' && mode === 'dispatch') await lease.claimSlot(slot);
  if (decision !== 'eligible') return decision;
  if (mode === 'observe') return 'would-dispatch';
  const token = await client.installationToken(env, now());
  const [currentRevision, currentMarket, currentLadder] = await Promise.all([
    client.head(), client.runs('market.yml', token), client.runs('ladder.yml', token),
  ]);
  const checkedAt = now();
  if (currentRevision !== revision || dueSlot(checkedAt) !== slot ||
      activeTradeLeagues(directory, checkedAt)?.join(',') !== leagues.join(','))
    return 'recheck-next-tick';
  const rechecked = ladderDecision(checkedAt, slot, official, leagues, times, currentMarket, currentLadder);
  if (rechecked !== 'eligible') return rechecked;
  // Claim before POST; if GitHub accepts it but the reply is lost, the slot is
  // still consumed and no later tick can dispatch it twice.
  if (!(await lease.claimSlot(slot))) return 'already-claimed';
  const runId = await client.dispatchLadder(token);
  return runId === null
    ? { status: 'dispatch-unconfirmed', slot }
    : { status: 'dispatched', slot, runId };
}
