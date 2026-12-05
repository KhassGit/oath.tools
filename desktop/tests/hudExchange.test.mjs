import assert from 'node:assert/strict';
import test from 'node:test';
import { hudExchange } from '../personal/hudExchange.mjs';

const now = Date.parse('2026-12-05T16:00:00Z');
const fresh = '2026-12-05T15:00:00Z';
const old = '2026-12-05T09:00:00Z';
const future = '2026-12-05T17:00:00Z';
const market = { league: 'am2-sc-trade', snapshotOrigin: 'live', capped: false };
const book = { rivenstone: { buy: 60 } };

test('HUD distinguishes absence of market evidence from a fresh snapshot with no offers', () => {
  assert.deepEqual(hudExchange({}, undefined, undefined, now), {
    status: 'unavailable',
    rate: null,
    timestamp: null,
  });
  assert.equal(hudExchange({}, {}, fresh, now).status, 'unavailable');
  assert.equal(hudExchange({}, market, fresh, now).status, 'empty');
  assert.equal(hudExchange({}, market, old, now).status, 'unavailable');
  assert.equal(hudExchange(book, market, future, now).rate, null);
  assert.equal(hudExchange(book, { ...market, offline: true }, fresh, now).rate, null);
});

test('positive exchange quotes are dated, saved after expiry or explicitly manual', () => {
  assert.deepEqual(hudExchange(book, market, fresh, now), {
    status: 'live',
    rate: 60,
    timestamp: fresh,
  });
  assert.deepEqual(hudExchange(book, market, old, now), {
    status: 'saved',
    rate: 60,
    timestamp: old,
  });
  const manual = { offline: true, coins: { gloomsilver: { manual: true, rate: 1 / 60 } } };
  assert.deepEqual(hudExchange(book, manual, undefined, now), {
    status: 'manual',
    rate: 60,
    timestamp: null,
  });
});

test('a recently saved snapshot cannot pass for a network-confirmed offer or zero', () => {
  const cached = { ...market, snapshotOrigin: 'cached' };
  assert.deepEqual(hudExchange(book, cached, fresh, now), {
    status: 'saved',
    rate: 60,
    timestamp: fresh,
  });
  assert.equal(hudExchange({}, cached, fresh, now).status, 'unavailable');
  assert.equal(hudExchange({}, { ...cached, snapshotOrigin: 'live' }, fresh, now).status, 'empty');
});

test('a fresh partial or unverified market cannot prove there are no exchange offers', () => {
  assert.equal(hudExchange({}, { ...market, capped: true }, fresh, now).status, 'sample');
  assert.equal(hudExchange(book, { ...market, capped: true }, fresh, now).status, 'live');
  assert.equal(hudExchange({}, { ...market, capped: undefined }, fresh, now).status, 'unavailable');
  assert.equal(
    hudExchange({}, { ...market, snapshotOrigin: null }, fresh, now).status,
    'unavailable',
  );
  assert.equal(hudExchange(book, { ...market, snapshotOrigin: null }, fresh, now).status, 'saved');
});
