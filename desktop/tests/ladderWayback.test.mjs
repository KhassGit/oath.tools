import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isExactLadderProfile,
  ladderHistoryUrl,
  ladderSnapshotUrl,
  parseLadderHistory,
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
