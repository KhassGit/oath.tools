import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isExactLadderProfile,
  ladderHistoryUrl,
  ladderSnapshotUrl,
  parseLadderHistory,
  readExactLadderProfile,
  requireMatchingLadderArchiveLeague,
  validateLadderSnapshot,
} from '../ladderWayback.mjs';

const league = 'am2-sc-trade';
const latest = {
  day: '2026-12-05',
  time: '2026-12-05T19:31:00Z',
  revision: 'a'.repeat(40),
};
const old = {
  day: '2026-12-04',
  time: '2026-12-04T19:31:00Z',
  revision: 'b'.repeat(40),
};

test('uses immutable revisions and exact league paths', () => {
  assert.match(ladderHistoryUrl(league), /market-history\/ladders\/am2-sc-trade\//);
  assert.match(ladderSnapshotUrl('bt1-sc-trade', latest.revision), /aaa\/ladder.json$/);
  assert.throws(() => ladderSnapshotUrl(league, 'market-history'));
  assert.throws(() => ladderHistoryUrl('../another'));
});

test('rejects wrong leagues, reordered and duplicate dates, and wrong snapshot payload', () => {
  const feed = { schema: 1, league, snapshots: [latest, old] };
  assert.deepEqual(parseLadderHistory(feed, league), [latest, old]);
  assert.throws(() => parseLadderHistory(feed, 'bt1-sc-trade'));
  assert.throws(() => parseLadderHistory({ ...feed, snapshots: [old, latest] }, league));
  assert.throws(() => parseLadderHistory({ ...feed, snapshots: [latest, latest] }, league));
  assert.throws(() => validateLadderSnapshot({ time: latest.time, heroes: [] }, old));
  const saved = { time: old.time, heroes: [{ hero: 'test' }] };
  assert.equal(validateLadderSnapshot(saved, old), saved);
});

test('never substitutes the current build, another hero, or another league for an old profile', () => {
  const hero = { hero: 'test', updated_at: old.time };
  const full = { ...hero, league, build: { items: [] } };
  assert.equal(isExactLadderProfile(full, hero, league), true);
  assert.equal(isExactLadderProfile({ ...full, updated_at: latest.time }, hero, league), false);
  assert.equal(isExactLadderProfile(full, hero, 'bt1-sc-trade'), false);
  assert.equal(isExactLadderProfile(full, { ...hero, hero: 'other' }, league), false);
  assert.equal(isExactLadderProfile(full, { ...hero, updated_at: 'unknown' }, league), false);
});

test('archive fetch separates a valid full profile from a broken reference', async () => {
  const hero = { hero: 'test', updated_at: old.time, profile_archive: 'c'.repeat(64) };
  const full = { ...hero, schema: 1, league, build: { items: [] } };
  const read = (profile) => async (id, rev, digest, maxBytes) => {
    assert.equal(id, league);
    assert.equal(rev, old.revision);
    assert.equal(digest, hero.profile_archive);
    assert.equal(maxBytes, 192 * 1024);
    return profile;
  };
  assert.equal(await readExactLadderProfile(league, old.revision, hero, read(full)), full);
  for (const invalid of [{ ...full, schema: 2 }, { ...full, updated_at: latest.time }, null]) {
    await assert.rejects(
      readExactLadderProfile(league, old.revision, hero, read(invalid)),
      /does not match/,
    );
  }
  await assert.rejects(
    readExactLadderProfile(league, old.revision, hero, async () => {
      throw Error('Historical object unavailable');
    }),
    /unavailable/,
  );
});

test('display does not reinterpret saved nodes using a shared but different topology version', async () => {
  const { exactArchivedTree } = await import('../ladderWayback.mjs');
  const profile = { saved_on_build: 103, build: { tree_version: 27, passive_nodes: ['known'] } };
  const tree = { saved_on_build: 103, tree_version: 27, nodes: [{ Id: 'known' }] };
  assert.equal(exactArchivedTree(tree, profile), tree);
  assert.equal(exactArchivedTree({ ...tree, saved_on_build: 102 }, profile), null);
  assert.equal(exactArchivedTree(tree, { ...profile, saved_on_build: undefined }), null);
  assert.equal(exactArchivedTree({ ...tree, nodes: [{ Id: 'other' }] }, profile), null);
});

test('public profile equality checks microseconds, not only JavaScript milliseconds', () => {
  const hero = { hero: 'test', updated_at: '2026-12-05T12:00:00.012345Z' };
  const profile = { ...hero, updated_at: '2026-12-05T12:00:00.012346Z', league, build: {} };
  assert.equal(isExactLadderProfile(profile, hero, league), false);
  assert.equal(
    isExactLadderProfile(
      { ...profile, updated_at: '2026-12-05T12:00:00.012345+00:00' },
      hero,
      league,
    ),
    true,
  );
});

test('uses canonical UTC date and time independent of a device timezone', async () => {
  const { formatLadderSnapshotTime } = await import('../ladderWayback.mjs');
  assert.equal(formatLadderSnapshotTime('2026-12-06T00:01:05+03:00'), '2026-12-05 21:01 UTC');
  assert.equal(formatLadderSnapshotTime('2026-12-06T00:00:00Z'), '2026-12-06 00:00 UTC');
  assert.throws(() =>
    parseLadderHistory(
      {
        schema: 1,
        league,
        snapshots: [{ ...latest, time: '2026-12-05T00:01:00+03:00' }],
      },
      league,
    ),
  );
});

test('the open UTC day is served only by Latest, not by daily Wayback', async () => {
  const { closedLadderDates } = await import('../ladderWayback.mjs');
  assert.deepEqual(closedLadderDates([latest, old], Date.parse('2026-12-05T23:59:59Z')), [old]);
  assert.deepEqual(closedLadderDates([latest, old], Date.parse('2026-12-06T00:00:00Z')), [
    latest,
    old,
  ]);
});

const armor = ['Helm', 'Chest', 'Gloves', 'Boots', 'Belt', 'Amulet'].map((slot) => ({
  base: slot.toLowerCase(),
  unique: '',
  rarity: 'Rare',
  slot,
}));
const sampleDate = (d) => ({
  day: '2026-12-' + String(d).padStart(2, '0'),
  time: '2026-12-' + String(d).padStart(2, '0') + 'T12:00:00Z',
  revision: d.toString(16).padStart(40, 'b'),
});
const captured = (date, items, hero = 'stable') => {
  const row = {
    hero,
    name: 'Same Name',
    updated_at: date.time,
    profile_archive: 'a'.repeat(64),
    gear_keys: items.map((item) => [item.base, item.unique, item.rarity]),
  };
  return {
    row,
    profile: {
      schema: 1,
      hero,
      league,
      updated_at: row.updated_at,
      build: { items, skills: [], passive_nodes: [] },
    },
  };
};

test('picks the nearest genuinely more equipped archived build of the same ID only', async () => {
  const { findEarlierEquippedLadderBuild } = await import('../ladderWayback.mjs');
  const selected = sampleDate(10);
  const original = captured(selected, armor.slice(0, 1));
  const history = [sampleDate(7), sampleDate(11), sampleDate(9), sampleDate(8), selected];
  const byDay = new Map([
    [history[2].time, captured(history[2], armor, 'different-id')],
    [history[3].time, captured(history[3], armor.slice(0, 5))],
    [history[0].time, captured(history[0], armor)],
  ]);
  const visited = [];
  const input = {
    league,
    selected,
    snapshots: history,
    ...original,
    readSnapshot: async (id, source) => {
      assert.equal(id, league);
      visited.push(source.time);
      return { time: source.time, heroes: [byDay.get(source.time).row] };
    },
    readProfile: async (id, source) => {
      assert.equal(id, league);
      return byDay.get(source.time).profile;
    },
  };
  const alternative = await findEarlierEquippedLadderBuild(input);
  assert.equal(alternative.source, history[3]);
  assert.equal(alternative.equipped, 5);
  assert.equal(alternative.originalSlots, 1);
  assert.deepEqual(visited, [history[2].time, history[3].time]);
  assert.equal(original.profile.build.items.length, 1);
});

test('missing, clipped, mismatched, or already dressed sources do not trigger the fallback', async () => {
  const { findEarlierEquippedLadderBuild } = await import('../ladderWayback.mjs');
  const selected = sampleDate(10);
  const original = captured(selected, armor.slice(0, 1));
  const input = {
    league,
    selected,
    snapshots: [sampleDate(9)],
    ...original,
    readSnapshot: () => {
      assert.fail('history must not be fetched');
    },
  };
  assert.equal(await findEarlierEquippedLadderBuild({ ...input, profile: null }), null);
  assert.equal(
    await findEarlierEquippedLadderBuild({
      ...input,
      row: { ...original.row, gear_keys: undefined },
    }),
    null,
  );
  assert.equal(
    await findEarlierEquippedLadderBuild({
      ...input,
      row: { ...original.row, gear_keys: original.row.gear_keys.slice(1) },
    }),
    null,
  );
  assert.equal(
    await findEarlierEquippedLadderBuild({ ...input, ...captured(selected, armor.slice(0, 2)) }),
    null,
  );
  assert.equal(
    await findEarlierEquippedLadderBuild({
      ...input,
      ...captured(selected, [{ ...armor[0], slot: 'Unknown' }]),
    }),
    null,
  );
});

test('fallback scans at most four prior daily snapshots and refuses a different league', async () => {
  const { findEarlierEquippedLadderBuild } = await import('../ladderWayback.mjs');
  const selected = sampleDate(10);
  const snapshots = [9, 8, 7, 6, 5, 4].map(sampleDate);
  const original = captured(selected, []);
  const visited = [];
  const result = await findEarlierEquippedLadderBuild({
    league,
    selected,
    snapshots,
    ...original,
    readSnapshot: async (_, source) => {
      visited.push(source.time);
      return { time: source.time, heroes: [captured(source, armor).row] };
    },
    readProfile: async (_, source) => ({
      ...captured(source, armor).profile,
      league: 'am2-hc-trade',
    }),
  });
  assert.equal(result, null);
  assert.deepEqual(
    visited,
    snapshots.slice(0, 4).map((source) => source.time),
  );
});

test('dressed two-hand builds need no off-hand, and accessory slots count toward main gear', async () => {
  const { confirmedEquipmentSlots } = await import('../ladderWayback.mjs');
  const date = sampleDate(10);
  const extra = ['MainHand', 'Ring1', 'Ring2'].map((slot) => ({
    base: slot.toLowerCase(),
    unique: '',
    rarity: 'Rare',
    slot,
  }));
  const twoHanded = captured(date, [...armor, ...extra]);
  assert.equal(confirmedEquipmentSlots(twoHanded.profile, twoHanded.row), 9);

  const sparse = captured(date, [armor[0], extra[0], { ...armor[1], slot: 'OffHand' }]);
  assert.equal(confirmedEquipmentSlots(sparse.profile, sparse.row), 2);
});

test('the profile switches to the exact hero row, never a look-alike when absent', async () => {
  const { readLadderProfileView } = await import('../ladderWayback.mjs');
  const current = { hero: 'test', name: 'Same Name', rank: 7 };
  const duplicate = { hero: 'other', name: 'Same Name', rank: 1 };
  const historical = { ...current, rank: 29 };
  const index = { time: old.time, heroes: [duplicate, historical] };
  assert.deepEqual(await readLadderProfileView(current.hero, async () => index), {
    index,
    hero: historical,
  });
  assert.equal(
    await readLadderProfileView(current.hero, async () => ({ heroes: [duplicate] })),
    null,
  );
  await assert.rejects(
    readLadderProfileView(current.hero, async () => {
      throw Error('offline');
    }),
  );
});

test('shared captures can prove older indexes by the public build path', () => {
  const hero = { build: 'builds/am2-sc-trade/Warrior/c7c8bf945771b2bb.json' };
  assert.doesNotThrow(() => requireMatchingLadderArchiveLeague({}, hero, league));
  assert.doesNotThrow(() => requireMatchingLadderArchiveLeague({ league }, hero, league));
  assert.throws(() => requireMatchingLadderArchiveLeague({ league: 'am2-hc-trade' }, hero, league));
  assert.throws(() => requireMatchingLadderArchiveLeague({}, hero, 'am2-hc-trade'));
  assert.throws(() => requireMatchingLadderArchiveLeague({}, {}, league));
});
