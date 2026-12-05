import test from 'node:test';
import assert from 'node:assert/strict';
import { listingAge, LISTING_LISTED_AT } from '../listingAge.mjs';

const now = Date.parse('2026-12-05T18:31:00Z');

test('uses the listing UTC instant, not the snapshot date or the local timezone', () => {
  const raw = '2026-12-05T14:46:50.085319+00:00';
  const offset = '2026-12-05T17:46:50.085319+03:00';
  assert.match(listingAge(raw, now, 'en'), /^3.*ago$/);
  assert.equal(listingAge(raw, now, 'ru'), listingAge(offset, now, 'ru'));
  assert.match(listingAge(raw, now, 'ru'), /^3.*назад$/);
  assert.match(listingAge('2026-12-04T15:00:00Z', now, 'en'), /^1.*ago$/);
  assert.match(listingAge('2026-12-05T18:29:00Z', now, 'en'), /^2.*ago$/);
  assert.equal(listingAge('2026-12-05T18:30:55Z', now, 'en'), 'now');
});

test('missing, old-cache, timezone-less, and future values remain unknown', () => {
  const legacyRow = Array(14).fill(null);
  for (const value of [
    legacyRow[LISTING_LISTED_AT],
    null,
    '-',
    '2026-12-05T14:46:50',
    '2026-12-05T18:45:00Z',
  ])
    assert.equal(listingAge(value, now, 'en'), '—');
});
