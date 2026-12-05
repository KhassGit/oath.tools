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
      missingAt: departure,
    },
  ]);
  assert.deepEqual(recentMarketOffers(previous, Date.parse('2026-12-05T18:35:00Z')), []);
  assert.deepEqual(recentMarketOffers(previous, Date.parse('2026-12-05T18:00:00Z')), []);
});
