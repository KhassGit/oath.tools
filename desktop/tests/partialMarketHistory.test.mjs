import test from 'node:test';
import assert from 'node:assert/strict';
import { historyPeriod, loadHistory, marketArchiveState, medianChange } from '../history.js';
import { historicalFloors } from '../personal/historicalFloors.mjs';

test('partial history rows preserve available prices and usable loot floors', async (t) => {
  const time = Date.UTC(2026, 11, 3);
  const rows = [
    null,
    {},
    [null, '', 'Normal', '', 'rivenstone', 1, 1],
    ['base', 'ring', 'Unique', '', 'rivenstone', null, 7],
    ['base', '', 'Normal', '', 'gold', 0, null],
  ];
  globalThis.window = { oath: { leagueState: () => ({ marketLeague: { id: 'am1-sc-trade' } }) } };
  t.after(() => {
    delete globalThis.window;
  });
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    json: async () => ({ sample: { time, directQuotes: true, rows } }),
  }));
  const history = await loadHistory();
  assert.deepEqual(history[new Date(time).toISOString()].rows, rows.slice(-2));
  assert.deepEqual(historicalFloors(history, time).ring, { last: 7, days: 1 });
});

test('hourly history survives a daily feed failure and a failed empty response can retry', async (t) => {
  let recover = false;
  globalThis.window = { oath: { leagueState: () => ({ marketLeague: { id: 'am1-hc-trade' } }) } };
  t.after(() => {
    delete globalThis.window;
  });
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/history.json')) throw Error('Daily feed unavailable');
    return {
      ok: true,
      json: async () =>
        recover
          ? {
              sample: {
                time: '2026-12-03T08:00:00Z',
                directQuotes: true,
                rows: [['base', '', 'Normal', '', 'gold', 3, 2]],
              },
            }
          : {},
    };
  });
  await assert.rejects(loadHistory(), /Daily feed unavailable/);
  recover = true;
  const history = await loadHistory();
  assert.equal(history['2026-12-03T08:00:00.000Z'].rows[0][6], 2);
});

test('live chart windows expire stale quotes while archived windows end at the last snapshot', () => {
  const dates = ['2026-12-01T10:00:00Z', '2026-12-02T10:00:00Z'];
  const now = Date.parse('2026-12-03T10:00:00Z');
  assert.deepEqual(historyPeriod(dates, 1, now, false), []);
  assert.deepEqual(historyPeriod(dates, 1, now, true), dates.slice(-1));
  assert.deepEqual(historyPeriod([...dates, '2026-12-04T10:00:00Z'], 7, now, false), dates);
});

test('median change compares distinct quotes within the window and skips missing medians', () => {
  const end = Date.UTC(2026, 11, 3);
  const pts = [0, 1, 2, 3].map((hours) => [
    (end - (3 - hours) * 3600000) / 86400000,
    [null, 8, 12, 16][hours],
  ]);
  assert.equal(medianChange(pts, 16, end, end, 1), 100);
  assert.equal(medianChange(pts.slice(-1), 16, end, end, 1), null);
  assert.equal(medianChange(pts, 0, end, end, 1), -100);
  assert.equal(medianChange(pts, 16, end - 86400000, end, 1), null);
  assert.equal(medianChange(pts, 16, end + 1, end, 1), null);
  assert.equal(medianChange([[pts[0][0], 0]], 16, end, end, 1), null);
});

test('each feed keeps its last good observations across failures and regressing reads', async (t) => {
  let phase = 0;
  let now = Date.parse('2026-12-05T13:00:00Z');
  const dailyOld = '2026-12-04T22:00:00.000Z';
  const dailyNew = '2026-12-05T05:30:00.000Z';
  const hourOld = '2026-12-05T09:00:00.000Z';
  const hourNew = '2026-12-05T12:00:00.000Z';
  const hourEmpty = '2026-12-05T13:00:00.000Z';
  const row = ['base', '', 'Normal', '', 'gold', 3, 2];
  const feed = (time, rows = [row]) => ({ sample: { time, directQuotes: true, rows } });
  let league = 'fixture-sc-trade';
  globalThis.window = { oath: { leagueState: () => ({ marketLeague: { id: league } }) } };
  t.after(() => {
    delete globalThis.window;
  });
  t.mock.method(Date, 'now', () => now);
  const fetcher = t.mock.method(globalThis, 'fetch', async (url) => {
    const daily = url.endsWith('/history.json');
    if (!url.includes('/fixture-sc-trade/')) return { status: 404 };
    if (phase === 1 && daily) throw Error('Daily feed unavailable');
    const json =
      phase === 0
        ? daily
          ? feed(dailyNew)
          : feed(hourNew)
        : phase === 1
          ? feed(hourOld)
          : daily
            ? feed(dailyOld)
            : feed(hourEmpty, []);
    return { ok: true, json: async () => json };
  });
  const first = await loadHistory();
  assert.deepEqual(Object.keys(first).sort(), [dailyNew, hourNew]);
  await loadHistory();
  assert.equal(fetcher.mock.calls.length, 2, 'the five-minute cache avoids extra requests');
  phase++;
  now += 300000;
  assert.deepEqual(await loadHistory(), first);
  phase++;
  now += 300000;
  const recovered = await loadHistory();
  assert.deepEqual(Object.keys(recovered).sort(), [dailyNew, hourEmpty]);
  assert.deepEqual(recovered[hourEmpty].rows, [], 'a verified newer zero replaces old rows');
  league = 'fixture-hc-trade';
  assert.deepEqual(await loadHistory(), {}, 'no fallback to another league');
});

test('missing history and overdue active history have distinct states', () => {
  const snapshot = '2026-12-05T10:00:00Z';
  const late = Date.parse('2026-12-05T12:00:00Z');
  assert.equal(marketArchiveState(null, late, false), 'unavailable');
  assert.equal(marketArchiveState(snapshot, late - 1, false), 'available');
  assert.equal(marketArchiveState(snapshot, late, false), 'delayed');
  assert.equal(marketArchiveState(snapshot, late, true), 'available');
});

test('archive loader prefers complete copies only at the same exact observation', async (t) => {
  const league = 'coverage-sc-trade';
  const date = '2026-12-05T12:00:00.000Z';
  const firstTime = '2026-12-05T12:00:00.000001Z';
  const offsetTime = '2026-12-05T15:00:00.000001+03:00';
  const laterTime = '2026-12-05T12:00:00.000002Z';
  const oldDate = '2026-12-05T11:00:00.000Z';
  const row = ['base', '', 'Normal', '', 'gold', 3, 2];
  const point = (time, capped, rows) => ({ time, directQuotes: true, rows, capped });
  const complete = point(firstTime, false, [row]);
  const partial = point(offsetTime, true, []);
  const unknown = point(offsetTime, undefined, []);
  const later = point(laterTime, true, []);
  const old = point(oldDate, false, [row]);
  let phase = 0;
  let now = Date.parse(date);
  globalThis.window = { oath: { leagueState: () => ({ marketLeague: { id: league } }) } };
  t.after(() => {
    delete globalThis.window;
  });
  t.mock.method(Date, 'now', () => now);
  const fetcher = t.mock.method(globalThis, 'fetch', async (url) => {
    const daily = url.endsWith('/history.json');
    const bodies = [
      [{ old, complete, sameEndpointPartial: partial }, { partial }],
      [{ unknown }, { partial }],
      [{ later }, { complete }],
      [{ partial }, { complete }],
    ];
    return { ok: true, json: async () => bodies[phase][daily ? 0 : 1] };
  });
  const next = async () => {
    phase++;
    now += 300000;
    return loadHistory();
  };

  const a = await loadHistory();
  assert.equal(a[date].sourceTime, firstTime, 'complete beats same-time capped copies');
  assert.equal(a[date].capped, false);
  assert.deepEqual(a[date].rows, [row]);
  assert.ok(a[oldDate]);
  const b = await next();
  assert.deepEqual(b[date], a[date], 'equal-time unknown must not replace cached complete');
  assert.equal(b[oldDate], undefined, 'fresh endpoint can remove old observations');
  const c = await next();
  assert.equal(c[date].sourceTime, laterTime, 'newer capped is not an older complete observation');
  assert.equal(c[date].capped, true);
  assert.deepEqual(c[date].rows, []);
  assert.deepEqual(await next(), c, 'a one-microsecond stale refresh cannot erase the later point');
  assert.equal(fetcher.mock.calls.length, 8, 'two requests per refresh, no additional reads');
});
