const minute = 60_000;
const hour = 60 * minute;
const scheduledMinute = 55;
const grace = 15 * minute;
const freshnessSlack = 10 * minute;
const leagues = ['am2-sc-trade', 'am2-hc-trade'];
const active = new Set(['queued', 'in_progress', 'requested', 'waiting', 'pending']);
const stamp = (value) => typeof value === 'string' && /(?:Z|[+-]\d\d:\d\d)$/.test(value) ? Date.parse(value) : NaN;

export function dueSlot(now) {
  return Math.floor((now - grace - scheduledMinute * minute) / hour) * hour + scheduledMinute * minute;
}

export function ladderDecision(now, slot, official, published, marketRuns, ladderRuns) {
  if (!Array.isArray(official?.leagues) || !leagues.every((id) => official.leagues.includes(id)))
    return 'unknown-leagues';
  const upstream = stamp(official.ladder_updated_at);
  if (!Number.isFinite(upstream) || upstream > now) return 'unknown-upstream';
  if (!leagues.every((id) => Number.isFinite(stamp(published[id])) && stamp(published[id]) <= now))
    return 'unknown-publication';
  const stale = leagues.filter((id) => stamp(published[id]) < slot - freshnessSlack);
  if (!stale.length) return 'fresh';
  if (marketRuns.some((r) => active.has(r?.status)) || ladderRuns.some((r) => active.has(r?.status)))
    return 'busy';
  if (ladderRuns.some((r) => r?.status !== 'completed' || !Number.isFinite(stamp(r.created_at))))
    return 'unknown-runs';
  if (stale.some((id) => upstream <= stamp(published[id])) || upstream < slot - freshnessSlack)
    return 'upstream-unchanged';
  return 'eligible';
}

async function readJson(fetcher, url, maxBytes) {
  const r = await fetcher(url, { redirect: 'error', signal: AbortSignal.timeout(8_000) });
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
  if (!leagues.includes(league) || !/^[0-9a-f]{40}$/.test(revision)) throw Error('ladder-source-path');
  const data = await readJson(fetcher, 'https://raw.githubusercontent.com/KhassGit/oath.tools/' +
    revision + '/ladders/' + league + '/ladder.json', 12_000_000);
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
  const [revision, official, market, ladder] = await Promise.all([
    client.head(), readJson(fetcher, 'https://api.playbrokenoath.com/v1/version.json', 250_000),
    client.runs('market.yml'), client.runs('ladder.yml'),
  ]);
  if ([...market, ...ladder].some((r) => active.has(r?.status))) return 'busy';
  const times = Object.fromEntries(await Promise.all(leagues.map(async (league) =>
    [league, await publishedLadder(fetcher, revision, league)])));
  const decision = ladderDecision(started, slot, official, times, market, ladder);
  if (decision === 'fresh' && mode === 'dispatch') await lease.claimSlot(slot);
  if (decision !== 'eligible') return decision;
  if (mode === 'observe') return 'would-dispatch';
  const token = await client.installationToken(env, now());
  const [currentRevision, currentMarket, currentLadder] = await Promise.all([
    client.head(), client.runs('market.yml', token), client.runs('ladder.yml', token),
  ]);
  if (currentRevision !== revision || dueSlot(now()) !== slot) return 'recheck-next-tick';
  const rechecked = ladderDecision(now(), slot, official, times, currentMarket, currentLadder);
  if (rechecked !== 'eligible') return rechecked;
  // Claim before POST; if GitHub accepts it but the reply is lost, the slot is
  // still consumed and no later tick can dispatch it twice.
  if (!(await lease.claimSlot(slot))) return 'already-claimed';
  const runId = await client.dispatchLadder(token);
  return runId === null
    ? { status: 'dispatch-unconfirmed', slot }
    : { status: 'dispatched', slot, runId };
}
