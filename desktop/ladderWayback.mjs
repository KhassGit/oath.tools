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

export function requireMatchingLadderArchiveLeague(index, hero, league) {
  // Early Wayback indexes have no league field. Their hero's explicit public
  // build path proves the league; the immutable full object is verified separately.
  if (
    (index.league != null && index.league !== league) ||
    !hero.build?.startsWith('builds/' + league + '/')
  )
    throw Error('Archive league mismatch');
}

export async function readLadderProfileView(heroId, readRankings) {
  const index = await readRankings();
  const hero = index.heroes.find((entry) => entry.hero === heroId);
  return hero ? { index, hero } : null;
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

export async function readExactLadderProfile(
  league,
  revision,
  hero,
  readObject = readLadderObject,
) {
  const profile = await readObject(league, revision, hero.profile_archive, 192 * 1024);
  if (profile?.schema !== 1 || !isExactLadderProfile(profile, hero, league))
    throw Error('Historical profile does not match this capture');
  return profile;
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

const coreEquipment = new Set([
  'MainHand',
  'Helm',
  'Chest',
  'Gloves',
  'Boots',
  'Belt',
  'Amulet',
  'Ring1',
  'Ring2',
]);
const otherEquipment = new Set(['OffHand', 'Idol', 'DwarvenRune', 'Other']);
export const earlierLadderLookback = 4;
const sparseCorePercent = 80;
const dressedCoreSlots = 5;

function equipKey(base, unique, rarity) {
  return typeof base === 'string' &&
    base.length &&
    typeof unique === 'string' &&
    typeof rarity === 'string' &&
    rarity.length
    ? JSON.stringify([base.toLowerCase(), unique.toLowerCase(), rarity])
    : null;
}

// A keys-only row, an incomplete item array, or an unknown slot is not proof
// the hero was unequipped. These two lists are emitted from the same exact build.
export function confirmedEquipmentSlots(profile, row) {
  const items = profile?.build?.items;
  if (
    !Array.isArray(items) ||
    !Array.isArray(row?.gear_keys) ||
    items.length !== row.gear_keys.length
  )
    return null;
  const keys = row.gear_keys.map((key) =>
    Array.isArray(key) && key.length === 3 ? equipKey(...key) : null,
  );
  const projected = [];
  const slots = new Set();
  for (const item of items) {
    if (!item || !(coreEquipment.has(item.slot) || otherEquipment.has(item.slot))) return null;
    projected.push(equipKey(item.base, item.unique ?? '', item.rarity));
    if (coreEquipment.has(item.slot)) {
      if (slots.has(item.slot)) return null;
      slots.add(item.slot);
    }
  }
  if (keys.includes(null) || projected.includes(null)) return null;
  projected.sort();
  return keys.sort().every((key, index) => key === projected[index]) ? slots.size : null;
}

export async function findEarlierEquippedLadderBuild({
  league,
  selected,
  snapshots,
  row,
  profile,
  readSnapshot,
  readProfile,
  active = () => true,
}) {
  if (
    !selected ||
    !row?.hero ||
    profile?.schema !== 1 ||
    !isExactLadderProfile(profile, row, league)
  )
    return null;

  const originalSlots = confirmedEquipmentSlots(profile, row);
  if (
    originalSlots == null ||
    (coreEquipment.size - originalSlots) * 100 < coreEquipment.size * sparseCorePercent
  )
    return null;
  const start = Date.parse(selected.time);
  if (!Number.isFinite(start)) return null;
  const candidates = snapshots
    .filter((entry) => entry.day < selected.day && Date.parse(entry.time) < start)
    .sort((a, b) => Date.parse(b.time) - Date.parse(a.time))
    .slice(0, earlierLadderLookback);

  for (const source of candidates) {
    if (!active()) return null;
    try {
      const earlier = validateLadderSnapshot(
        await readSnapshot(league, source),
        source,
      ).heroes.filter((entry) => entry?.hero === row.hero);
      if (!active()) return null;
      if (earlier.length !== 1) continue;
      const [hero] = earlier;
      if (
        !hero.profile_archive ||
        !Array.isArray(hero.gear_keys) ||
        hero.gear_keys.length < dressedCoreSlots
      )
        continue;
      const candidate = await readProfile(league, source, hero);
      if (!active()) return null;
      if (
        candidate?.schema !== 1 ||
        !isExactLadderProfile(candidate, hero, league) ||
        !Array.isArray(candidate.build.skills) ||
        !Array.isArray(candidate.build.passive_nodes)
      )
        continue;
      const equipped = confirmedEquipmentSlots(candidate, hero);
      if (equipped != null && equipped >= dressedCoreSlots && equipped >= originalSlots + 3)
        return { source, hero, profile: candidate, originalSlots, equipped };
    } catch {
      // A broken candidate never substitutes for the selected date's actual build.
    }
  }
  return null;
}
