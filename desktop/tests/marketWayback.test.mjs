import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fetchMarketWaybackIndex,
  fetchMarketWaybackSnapshot,
  formatMarketWaybackTime,
  parseMarketWaybackIndex,
  parseMarketWaybackSnapshot,
} from '../marketWayback.mjs';

const league = 'am2-sc-trade';
const entry = {
  key: '20261205T053321489323Z',
  time: '2026-12-05T05:33:21.489323+00:00',
  capped: false,
  count: 1,
  omitted: 0,
};
const index = { schema: 1, league, snapshots: [entry] };
const row = [
  'ring',
  '',
  'Magic',
  '',
  2,
  84,
  '2026-12-05T05:14:22+00:00',
  { gold: 7, gloomsilver: 4 },
];
const document = { schema: 1, league, ...entry, rows: [row] };

test('only show snapshots belonging to the requested league and exact instant', () => {
  assert.deepEqual(parseMarketWaybackIndex(index, league), [entry]);
  assert.throws(() => parseMarketWaybackIndex(index, 'am2-hc-trade'));
  assert.throws(() => parseMarketWaybackIndex({ ...index, snapshots: [entry, entry] }, league));
  assert.deepEqual(parseMarketWaybackSnapshot(document, league, entry).rows, [row]);
  assert.throws(() =>
    parseMarketWaybackSnapshot({ ...document, time: '2026-12-05T05:34:21+00:00' }, league, entry),
  );
  assert.throws(() =>
    parseMarketWaybackSnapshot({ ...document, rows: [[...row, 'seller']] }, league, entry),
  );
});

test('scoped, credentialless file reads and no fabricated results for missing snapshots', async () => {
  const calls = [];
  const fetcher = async (url, opts) => {
    calls.push(url);
    assert.equal(opts.credentials, 'omit');
    return Response.json(url.endsWith('index.json') ? index : document);
  };
  const [picked] = await fetchMarketWaybackIndex(league, fetcher);
  assert.deepEqual((await fetchMarketWaybackSnapshot(league, picked, fetcher)).rows, [row]);
  assert.ok(calls.every((url) => url.includes('/market-history/leagues/am2-sc-trade/wayback-v1/')));
  const missing = async () => new Response(null, { status: 404 });
  assert.deepEqual(await fetchMarketWaybackIndex(league, missing), []);
  assert.equal(await fetchMarketWaybackSnapshot(league, entry, missing), null);
  await assert.rejects(
    fetchMarketWaybackIndex(league, async () => new Response('x'.repeat(16385))),
  );
});

test('labels the same UTC date for players on either side of midnight', () => {
  assert.equal(formatMarketWaybackTime(entry.time), '2026-12-05 05:33:21 UTC');
  assert.equal(formatMarketWaybackTime(null), '—');
});
