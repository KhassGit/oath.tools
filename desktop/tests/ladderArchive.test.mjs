import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ladderLeagueChoices, ladderSnapshotChoice, useArchivedLadder } from '../ladderArchive.mjs';

test('an empty post-reset feed does not hide the former league index', () => {
  const old = { end: '2026-12-04T15:27:07Z' };
  const current = { end: '2026-12-31T16:00:00Z' };
  const now = Date.parse('2026-12-04T22:00:00Z');
  const snapshot = { heroes: [{ hero: 'old' }] };
  assert.equal(useArchivedLadder(old, snapshot, { heroes: [] }, now), true);
  assert.equal(useArchivedLadder(old, snapshot, { heroes: [{ hero: 'old' }] }, now), false);
  assert.equal(useArchivedLadder(current, snapshot, { heroes: [] }, now), false);
  assert.equal(useArchivedLadder(old, { heroes: [] }, { heroes: [] }, now), false);
});

test('fresh and returning profiles can discover both finished public trade seasons', () => {
  const live = { id: 'am3-sc-trade', name: 'Current' };
  const privateLeague = { id: 'local:PRIVATE', private: true };
  const fresh = [live, privateLeague];
  const returning = [...fresh, { id: 'am2-sc-trade', name: 'Cached' }];
  const expected = ['am3-sc-trade', 'am2-sc-trade', 'am2-hc-trade', 'am1-sc-trade', 'am1-hc-trade'];
  assert.deepEqual(
    ladderLeagueChoices(fresh).map(({ id }) => id),
    expected,
  );
  assert.deepEqual(ladderLeagueChoices(returning), ladderLeagueChoices(fresh));
  assert.equal(ladderLeagueChoices(fresh)[0], live);
  assert.deepEqual(fresh, [live, privateLeague]);
});

test('a finished league defaults to its immutable capture even when its calendar is unavailable', () => {
  const [league] = ladderLeagueChoices([]);
  const pinned = ladderSnapshotChoice(league, [], '');
  assert.deepEqual(pinned, {
    day: '2026-12-10',
    revision: '71e579b9af736a9a9f978b0702c0435b0c388a5a',
    time: '2026-12-10T09:58:01.277Z',
  });
  const earlier = { day: '2026-12-09', revision: 'a'.repeat(40) };
  assert.equal(ladderSnapshotChoice(league, [earlier], earlier.revision), earlier);
  assert.equal(ladderSnapshotChoice(league, [], earlier.revision), undefined);
  assert.equal(ladderSnapshotChoice({ id: 'am3-sc-trade' }, [earlier], ''), undefined);
});
