import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateLadderSnapshot } from '../ladderWayback.mjs';
import {
  ladderLeagueChoices,
  ladderSnapshotChoice,
  readRollingLadderArchive,
  useArchivedLadder,
} from '../ladderArchive.mjs';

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

const duringAM3 = Date.parse('2026-12-14T12:30:00Z');

test('fresh and returning profiles can discover both finished public trade seasons', () => {
  const live = { id: 'am3-sc-trade', name: 'Current' };
  const privateLeague = { id: 'local:PRIVATE', private: true };
  const fresh = [live, privateLeague];
  const returning = [...fresh, { id: 'am2-sc-trade', name: 'Cached' }];
  const expected = ['am3-sc-trade', 'am2-sc-trade', 'am2-hc-trade', 'am1-sc-trade', 'am1-hc-trade'];
  assert.deepEqual(
    ladderLeagueChoices(fresh, duringAM3).map(({ id }) => id),
    expected,
  );
  assert.deepEqual(
    ladderLeagueChoices(returning, duringAM3),
    ladderLeagueChoices(fresh, duringAM3),
  );
  assert.equal(ladderLeagueChoices(fresh, duringAM3)[0], live);
  assert.deepEqual(fresh, [live, privateLeague]);
});

test('a finished league defaults to its immutable capture even when its calendar is unavailable', () => {
  const [league] = ladderLeagueChoices([], duringAM3);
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

test('AM3 trade archives appear at the verified cutoff without touching live or private leagues', () => {
  const close = Date.parse('2026-12-15T15:17:34.173909Z');
  const sc = { id: 'am3-sc-trade', name: 'Live', end: '2026-12-31T13:00:00Z' };
  const hc = { id: 'am3-hc-trade', name: 'Live HC', end: '2026-12-31T13:00:00Z' };
  const ssf = { id: 'am3-sc-ssf', name: 'Separate SSF' };
  const v4 = { id: 'am4-sc-trade', name: 'Next live league' };
  assert.deepEqual(ladderLeagueChoices([sc, hc, ssf], close - 1).slice(0, 3), [sc, hc, ssf]);
  assert.ok(!ladderLeagueChoices([], close - 1).some((league) => league.id.startsWith('am3')));
  const archived = ladderLeagueChoices([v4, ssf], close);
  const added = archived.filter((league) => league.rollingArchive);
  assert.deepEqual(
    added.map((league) => league.id),
    [sc.id, hc.id],
  );
  assert.ok(added.every((league) => league.latestArchive.day === '2026-12-15'));
  assert.ok(added.every((league) => league.latestArchive.time === '2026-12-15T05:43:00.455Z'));
  assert.ok(
    added.every(
      (league) => league.latestArchive.revision === '213a2a4d53ea64ac544f2c635e71e9b24e7782ae',
    ),
  );
  assert.ok(added.every((league) => league.archived));
  assert.deepEqual(archived.slice(0, 2), [v4, ssf]);
  assert.equal(
    ladderLeagueChoices([sc, hc], close).filter((league) => league.id === sc.id).length,
    1,
  );
  const stale = ladderLeagueChoices([v4, sc, hc], close);
  assert.equal(stale[0], v4);
  assert.ok(stale.find((league) => league.id === sc.id).rollingArchive);
  assert.ok(stale.find((league) => league.id === hc.id).rollingArchive);
});

test('a newer same-day capture wins only when its exact league object has rankings', async () => {
  const league = ladderLeagueChoices([], Date.parse('2027-01-01T13:00:00Z')).find(
    (item) => item.id === 'am3-sc-trade',
  );
  const fallback = league.latestArchive;
  const newer = { ...fallback, revision: 'd'.repeat(40), time: '2026-12-15T11:00:00Z' };
  const older = { ...fallback, revision: 'e'.repeat(40), time: '2026-12-15T04:00:00Z' };
  const filled = { heroes: [{ hero: 'exact' }] };
  const opened = await readRollingLadderArchive(league, [newer, older], (selected, row) => {
    assert.equal(selected.id, league.id);
    assert.equal(row, newer);
    return filled;
  });
  assert.equal(opened.snapshot, newer);
  assert.equal(ladderSnapshotChoice(league, [older], '', newer), newer);
  assert.equal(ladderSnapshotChoice(league, [older], older.revision, newer), older);

  for (const invalid of ['empty', 'unavailable']) {
    const attempts = [];
    const result = await readRollingLadderArchive(league, [newer], (_selected, row) => {
      attempts.push(row.revision);
      if (row === fallback) return filled;
      if (invalid === 'unavailable') throw Error('missing object');
      return { heroes: [] };
    });
    assert.equal(result.snapshot, fallback);
    assert.deepEqual(attempts, [newer.revision, fallback.revision]);
  }
  assert.equal((await readRollingLadderArchive(league, [], () => filled)).snapshot, fallback);
});

test('AM3 probes a second closed date only if the newest is unusable', async () => {
  const league = ladderLeagueChoices([], Date.parse('2027-01-01T13:00:00Z')).find(
    (item) => item.id === 'am3-sc-trade',
  );
  const fallback = league.latestArchive;
  const newest = { day: '2026-12-31', revision: 'd'.repeat(40), time: '2026-12-31T14:00:00Z' };
  const second = { day: '2026-12-30', revision: 'e'.repeat(40), time: '2026-12-30T14:00:00Z' };
  const third = { day: '2026-12-29', revision: 'f'.repeat(40), time: '2026-12-29T14:00:00Z' };
  for (const failure of ['timeout', 'empty', 'wrong league', 'wrong time', 'both missing']) {
    const reads = [];
    const result = await readRollingLadderArchive(
      league,
      [newest, second, third],
      async (selected, row, signal) => {
        reads.push(row);
        if (row === fallback) assert.equal(signal, undefined);
        if (failure === 'both missing' && row !== fallback) throw Error('missing');
        if (row === newest && failure === 'timeout') {
          return new Promise((_resolve, reject) =>
            signal.addEventListener('abort', () => reject(signal.reason), { once: true }),
          );
        }
        return validateLadderSnapshot(
          {
            time: row === newest && failure === 'wrong time' ? second.time : row.time,
            league: row === newest && failure === 'wrong league' ? 'am3-hc-trade' : selected.id,
            heroes: row === newest && failure === 'empty' ? [] : [{ hero: 'exact' }],
          },
          row,
          selected.id,
        );
      },
      { perReadMs: 8, budgetMs: 1000 },
    );
    assert.equal(result.snapshot, failure === 'both missing' ? fallback : second);
    assert.deepEqual(
      reads,
      failure === 'both missing' ? [newest, second, fallback] : [newest, second],
    );
  }
  const expired = await readRollingLadderArchive(
    league,
    [newest, second],
    (_selected, row) => {
      assert.equal(row, fallback);
      return { heroes: [{ hero: 'exact' }] };
    },
    { budgetMs: 0 },
  );
  assert.equal(expired.snapshot, fallback);
  assert.equal(ladderSnapshotChoice(league, [newest, second], newest.revision, second), newest);
});

test('AM3 immutable ranks reject a matching timestamp from the wrong league', () => {
  const time = '2026-12-14T08:18:00.428Z';
  const hc = { time, heroes: [], league: 'am3-hc-trade' };
  assert.equal(validateLadderSnapshot(hc, { time }, 'am3-hc-trade'), hc);
  assert.throws(() => validateLadderSnapshot(hc, { time }, 'am3-sc-trade'), /does not match/);
  assert.equal(validateLadderSnapshot({ time, heroes: [] }, { time }).time, time);
});
