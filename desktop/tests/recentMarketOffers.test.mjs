import test from 'node:test';
import assert from 'node:assert/strict';
import { previousOfferFromRow, recentMarketOffers } from '../recentMarketOffers.mjs';
import { filterListings } from '../pricecheck/listingFilters.mjs';

const departure = '2026-12-05T18:05:00Z';
const now = Date.parse('2026-12-05T18:30:00Z');
const fixture = [
  'core_prismatic_ring',
  '',
  'Magic',
  {},
  { gloomsilver: 14 },
  'Seller',
  80,
  2,
  null,
  ['listing', 'Core Touched Prismatic Ring', []],
  {},
  0,
  {},
  null,
  '2026-12-05T18:00:00Z',
  departure,
];
test('matching previous asks keep the previous price and expire independently of active asks', () => {
  const criteria = {
    base: 'core_prismatic_ring',
    rarity: 'Magic',
    eligibleBase: () => true,
    minLevel: '',
    maxLevel: '',
    groups: [],
    modifiers: [],
  };
  assert.deepEqual(filterListings([fixture], { ...criteria, base: 'prismatic_ring' }), []);
  const previous = filterListings([fixture], criteria).map(previousOfferFromRow);
  assert.deepEqual(recentMarketOffers(previous, now), [
    {
      id: 'listing',
      title: 'Core Touched Prismatic Ring',
      seller: 'Seller',
      prices: { gloomsilver: 14 },
      count: 2,
      listedAt: fixture[14],
      missingAt: departure,
    },
  ]);
  assert.deepEqual(recentMarketOffers(previous, Date.parse('2026-12-05T18:35:00Z')), []);
  assert.deepEqual(recentMarketOffers(previous, Date.parse('2026-12-05T18:00:00Z')), []);
});

test('both card sources omit unknown, impossible and post-absence listing times', () => {
  for (const listedAt of [
    undefined,
    null,
    'not a time',
    '2026-12-05T18:00:00',
    '2026-11-31T12:00:00Z',
    '2026-12-05T18:06:00Z',
  ]) {
    const row = [...fixture];
    row[14] = listedAt;
    const offer = previousOfferFromRow(row);
    for (const item of [offer, { ...offer, listedAt }]) {
      assert.equal(recentMarketOffers([item], now)[0].listedAt, null);
      assert.equal(recentMarketOffers([item], now)[0].missingAt, departure);
    }
  }
  const offer = { ...previousOfferFromRow(fixture), listedAt: '2026-12-05T20:00:00.123456+02:00' };
  assert.equal(recentMarketOffers([offer], now)[0].listedAt, offer.listedAt);
});

test('posting after first absence within the same millisecond is hidden', () => {
  const offer = { ...previousOfferFromRow(fixture), missingAt: '2026-12-05T18:05:00.123400Z' };
  const later = { ...offer, listedAt: '2026-12-05T18:05:00.123401Z' };
  const earlier = { ...offer, listedAt: '2026-12-05T18:05:00.123399Z' };
  assert.equal(recentMarketOffers([later], now)[0].listedAt, null);
  assert.equal(recentMarketOffers([earlier], now)[0].listedAt, earlier.listedAt);
});
