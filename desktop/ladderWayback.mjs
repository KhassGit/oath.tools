const root = 'https://raw.githubusercontent.com/KhassGit/oath.tools/';
const leagueId = /^[a-z0-9-]{1,48}$/;
const revisionId = /^[a-f0-9]{40}$/;
const day = /^\d{4}-\d{2}-\d{2}$/;

function leagueFolder(league) {
  if (!leagueId.test(league)) throw Error('Invalid public league');
  return league === 'bt1-sc-trade' ? '' : 'ladders/' + league + '/';
}

export function ladderHistoryUrl(league) {
  return root + 'market-history/' + leagueFolder(league) + 'ladder-history-v1.json';
}

export function ladderSnapshotUrl(league, revision) {
  if (!revisionId.test(revision)) throw Error('Invalid ladder revision');
  return root + revision + '/' + leagueFolder(league) + 'ladder.json';
}

export function parseLadderHistory(payload, league) {
  if (
    payload?.schema !== 1 ||
    payload.league !== league ||
    !Array.isArray(payload.snapshots) ||
    payload.snapshots.length > 45
  )
    throw Error('Invalid ladder archive');

  let previous = '';
  for (const entry of payload.snapshots) {
    if (
      !entry ||
      !day.test(entry.day) ||
      !revisionId.test(entry.revision) ||
      typeof entry.time !== 'string' ||
      !entry.time.startsWith(entry.day + 'T') ||
      !/(?:Z|\+00:00)$/.test(entry.time) ||
      !Number.isFinite(Date.parse(entry.time)) ||
      (previous && entry.day >= previous)
    )
      throw Error('Invalid ladder archive entry');
    previous = entry.day;
  }
  return payload.snapshots;
}

export function closedLadderDates(entries, now = Date.now()) {
  const utcDay = new Date(now).toISOString().slice(0, 10);
  return entries.filter((entry) => entry.day < utcDay);
}

export function formatLadderSnapshotTime(value) {
  const ms = Date.parse(value);
  return Number.isFinite(ms)
    ? new Date(ms).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
    : '—';
}

export function validateLadderSnapshot(payload, selected) {
  if (
    payload?.time !== selected.time ||
    !Array.isArray(payload.heroes) ||
    payload.heroes.length > 10000
  )
    throw Error('Ladder snapshot does not match the selected date');
  return payload;
}

export function isExactLadderProfile(profile, hero, league) {
  const historical = Date.parse(hero.updated_at);
  const fraction = (value) =>
    /\.(\d+)(?:Z|[+-]\d{2}:?\d{2})$/i.exec(value)?.[1]?.replace(/0+$/, '') || '';
  return Boolean(
    profile?.build &&
    profile.hero === hero.hero &&
    profile.league === league &&
    Number.isFinite(historical) &&
    historical === Date.parse(profile.updated_at) &&
    fraction(hero.updated_at) === fraction(profile.updated_at),
  );
}

export function ladderObjectUrl(league, revision, digest) {
  if (!revisionId.test(revision) || !/^[a-f0-9]{64}$/.test(digest))
    throw Error('Invalid historical object identifier');
  return root + revision + '/' + leagueFolder(league) + 'ladder-profiles/' + digest + '.json';
}

export async function readLadderObject(league, revision, digest, maxBytes, fetcher = fetch) {
  const response = await fetcher(ladderObjectUrl(league, revision, digest), {
    signal: AbortSignal.timeout(20000),
  });
  const reader = response.body?.getReader();
  if (!response.ok || !reader) throw Error('Historical object unavailable');
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > maxBytes) throw Error('Historical object too large');
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (Array.from(hash, (n) => n.toString(16).padStart(2, '0')).join('') !== digest)
    throw Error('Historical object checksums differ');
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}

export function exactArchivedTree(tree, profile) {
  if (
    !Number.isSafeInteger(profile.saved_on_build) ||
    tree?.saved_on_build !== profile.saved_on_build ||
    !Number.isSafeInteger(profile.build?.tree_version) ||
    tree?.tree_version !== profile.build.tree_version ||
    !Array.isArray(tree.nodes) ||
    !tree.nodes.length ||
    tree.nodes.length > 2500 ||
    !Array.isArray(profile.build.passive_nodes)
  )
    return null;
  const ids = new Set(tree.nodes.map((node) => node?.Id));
  return profile.build.passive_nodes.every((id) => ids.has(id)) ? tree : null;
}
