import assert from 'node:assert/strict';
import test from 'node:test';
import {
  historyWithLiveMarket,
  marketItemQuote,
  marketObservationTime,
  selectMarketSnapshot,
} from '../marketSnapshot.mjs';

const leagueId = 'am2-sc-trade';
const liveAt = '2026-12-05T05:42:00Z';
const saved = {
  time: '2026-12-05T05:35:00Z',
  rows: [['item', '', 'Rare', 'Boots', 'gold', 9, 8, 5]],
  capped: true,
  source: 'archive',
};
const live = { date: liveAt, marketRows: [], lootQuotes: { league: leagueId }, capped: false };

test('only usable data from the selected league takes precedence over that league’s history', () => {
  for (const bad of [
    { ...live, date: '' },
    { ...live, lootQuotes: { league: 'am1-sc-trade' } },
    { ...live, lootQuotes: { league: leagueId, offline: true } },
    { ...live, lootQuotes: { manual: true } },
    { ...live, marketRows: undefined },
  ])
    assert.deepEqual(selectMarketSnapshot(bad, saved, leagueId), saved);
  assert.equal(selectMarketSnapshot(live, saved, undefined), null);
  assert.equal(selectMarketSnapshot(null, { ...saved, time: 'invalid' }, leagueId), null);
});

test('a successful empty snapshot is authoritative and retains its own timestamp and cap', () => {
  assert.deepEqual(selectMarketSnapshot(live, saved, leagueId), {
    time: liveAt,
    rows: [],
    capped: false,
    source: 'scanner',
  });
});

test('chooses by actual timestamp, keeps newer snapshots, and prefers live at equal instants', () => {
  const older = { ...live, date: '2026-12-05T08:30:00+03:00' };
  const same = { ...live, date: '2026-12-05T08:35:00+03:00' };
  assert.deepEqual(selectMarketSnapshot(older, saved, leagueId), saved);
  assert.deepEqual(selectMarketSnapshot(same, saved, leagueId), {
    time: same.date,
    rows: [],
    capped: false,
    source: 'scanner',
  });
});

test('saved scanner rows keep their own origin and win only by snapshot time', () => {
  const cached = {
    ...live,
    snapshotOrigin: 'cached',
    marketRows: [['ring', '', 'Magic', 'Ring', 'gloomsilver', 5, 5, 1]],
  };
  assert.deepEqual(selectMarketSnapshot(cached, saved, leagueId), {
    time: liveAt,
    rows: cached.marketRows,
    capped: false,
    source: 'scanner-cache',
  });
  assert.equal(
    selectMarketSnapshot({ ...cached, snapshotOrigin: 'live' }, saved, leagueId).source,
    'scanner',
  );
  assert.deepEqual(
    selectMarketSnapshot({ ...cached, date: '2026-12-05T05:30:00Z' }, saved, leagueId),
    saved,
  );
  assert.deepEqual(
    selectMarketSnapshot({ ...cached, lootQuotes: { league: 'am1-sc-trade' } }, saved, leagueId),
    saved,
  );
});

test('market card quotes come from the selected snapshot, never the older chart', () => {
  const identity = saved.rows[0];
  const newest = selectMarketSnapshot(
    { ...live, marketRows: [[...identity.slice(0, 5), 14, 11, 3]] },
    saved,
    leagueId,
  );
  assert.deepEqual(marketItemQuote(newest, identity), {
    time: liveAt,
    source: 'scanner',
    capped: false,
    median: 14,
    minimum: 11,
  });
  assert.equal(marketItemQuote(selectMarketSnapshot(live, saved, leagueId), identity).median, null);
  assert.equal(marketItemQuote(newest, [...identity.slice(0, 4), 'gloomsilver']).minimum, null);
  assert.equal(marketItemQuote(null, identity), null);
  assert.equal(marketItemQuote(saved, identity).source, 'archive');
});

test('the chart takes the newer confirmed scanner snapshot without changing the saved archive', () => {
  const archive = { [saved.time]: saved };
  const scanner = {
    ...live,
    snapshotOrigin: 'live',
    marketRows: [[...saved.rows[0].slice(0, 5), 14, 11, 3]],
  };
  const chart = historyWithLiveMarket(archive, scanner, leagueId, Date.parse(liveAt) + 60_000);
  assert.equal(chart.live.sourceTime, liveAt);
  assert.equal(chart.live.rows[0][6], 11);
  assert.equal(chart.history['2026-12-05T05:42:00.000Z'], chart.live);
  assert.equal(chart.history[saved.time], saved);
  assert.deepEqual(Object.keys(archive), [saved.time]);
});

test('the chart will not append stale, saved, foreign, offline or future scanner data', () => {
  const archive = { [saved.time]: saved };
  const scanner = { ...live, snapshotOrigin: 'live' };
  const now = Date.parse(liveAt);
  for (const candidate of [
    { ...scanner, date: '2026-12-05T05:34:59Z' },
    { ...scanner, date: '2026-12-05T05:42:01Z' },
    { ...scanner, snapshotOrigin: 'cached' },
    { ...scanner, lootQuotes: { league: 'am1-sc-trade' } },
    { ...scanner, lootQuotes: { league: leagueId, offline: true } },
  ])
    assert.deepEqual(historyWithLiveMarket(archive, candidate, leagueId, now), {
      history: archive,
      live: null,
    });
});

test('a complete no-offer observation and a capped observation retain distinct evidence', () => {
  const scanner = { ...live, snapshotOrigin: 'live' };
  const now = Date.parse(liveAt);
  for (const capped of [false, true, undefined]) {
    const { live: observation } = historyWithLiveMarket({}, { ...scanner, capped }, leagueId, now);
    assert.deepEqual(observation.rows, []);
    assert.equal(observation.capped, capped);
    assert.equal(observation.sourceTime, liveAt);
  }
});

test('future-dated data cannot displace the valid card quote or suppress a valid chart point', () => {
  const now = Date.parse(liveAt);
  const ahead = '2026-12-05T05:42:30Z';
  const future = { ...live, date: ahead, snapshotOrigin: 'live' };
  const scanner = { ...live, snapshotOrigin: 'live' };
  assert.deepEqual(selectMarketSnapshot(future, saved, leagueId, now), saved);
  assert.equal(selectMarketSnapshot(null, { ...saved, time: ahead }, leagueId, now), null);
  const archive = { [saved.time]: saved, [ahead]: { ...saved, time: ahead } };
  assert.equal(historyWithLiveMarket(archive, scanner, leagueId, now).live.sourceTime, liveAt);
  assert.equal(marketObservationTime(ahead, now), NaN);
  assert.equal(marketObservationTime(ahead, Date.parse(ahead)), Date.parse(ahead));
});

test('market snapshots keep same-observation unique variant quotes separate', () => {
  const uniqueVariantRows = [['onyx', 'lantern', 2, 'rivenstone', 100, 100, 2, 2]];
  const saved = { time: liveAt, rows: [], uniqueVariantRows };
  assert.deepEqual(selectMarketSnapshot({}, saved, leagueId).uniqueVariantRows, uniqueVariantRows);
  const scanner = { ...live, uniqueVariantRows };
  assert.deepEqual(
    selectMarketSnapshot(scanner, null, leagueId).uniqueVariantRows,
    uniqueVariantRows,
  );
});

test('complete same-generation observations beat incomplete quotes and chart substitutions', () => {
  const time = '2026-12-05T05:42:00.555680+00:00';
  const displayTime = '2026-12-05T05:42:00.555Z';
  const complete = { ...saved, time, capped: false };
  const scanner = { ...live, date: '2026-12-05T08:42:00.55568+03:00', snapshotOrigin: 'live' };
  const now = Date.parse(time) + 60_000;
  for (const capped of [true, null, undefined]) {
    const partial = { ...scanner, capped };
    const archive = { [displayTime]: complete };
    const quote = selectMarketSnapshot(partial, complete, leagueId, now);
    assert.deepEqual(quote, complete);
    assert.equal(marketItemQuote(quote, saved.rows[0]).median, 9);
    assert.deepEqual(historyWithLiveMarket(archive, partial, leagueId, now), {
      history: archive,
      live: null,
    });
    const empty = { ...complete, rows: [] };
    assert.deepEqual(selectMarketSnapshot(partial, empty, leagueId, now), empty);
  }
  const sample = { ...complete, capped: true };
  const chart = historyWithLiveMarket({ [time]: sample }, scanner, leagueId, now);
  assert.deepEqual(Object.keys(chart.history), [displayTime]);
  assert.equal(chart.live.capped, false);
  assert.deepEqual(chart.live.rows, []);
  assert.equal(selectMarketSnapshot(scanner, sample, leagueId, now).capped, false);

  const unknown = selectMarketSnapshot({ ...scanner, capped: null }, null, leagueId, now);
  assert.equal(marketItemQuote(unknown, saved.rows[0]).capped, null);
});

test('a different microsecond is not the same market generation', () => {
  const complete = { ...saved, time: '2026-12-05T05:42:00.555680Z', capped: false };
  const scanner = { ...live, capped: true, snapshotOrigin: 'live' };
  const archive = { '2026-12-05T05:42:00.555Z': complete };
  const now = Date.parse(complete.time) + 60_000;
  const older = { ...scanner, date: '2026-12-05T05:42:00.555679Z' };
  const newer = { ...scanner, date: '2026-12-05T05:42:00.555681Z' };
  assert.deepEqual(selectMarketSnapshot(older, complete, leagueId, now), complete);
  assert.equal(historyWithLiveMarket(archive, older, leagueId, now).live, null);
  assert.equal(selectMarketSnapshot(newer, complete, leagueId, now).time, newer.date);
  assert.equal(historyWithLiveMarket(archive, newer, leagueId, now).live.sourceTime, newer.date);
});
