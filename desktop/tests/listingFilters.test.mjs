import test from 'node:test';
import assert from 'node:assert/strict';
import { filterListings } from '../pricecheck/listingFilters.mjs';

const defaults = {
  base: '',
  uniqueId: '',
  rarity: '',
  minLevel: '',
  maxLevel: '',
  eligibleBase: () => true,
  groups: [],
  modifiers: [],
};
function listing(base, rarity, id = '', damage = [8, 14], level = 84) {
  return [base, id, rarity, { damage }, {}, 'seller', level, 1, null, null, {}];
}
const normal = listing('mail', 'Normal');
const magic = listing('mail', 'Magic');
const rare = listing('mail', 'Rare');
const unique = listing('mail', 'Unique', 'lattice');
const otherBase = listing('gloves', 'Unique', 'lattice');
const primal = listing('mail', 'Unique', 'lattice_primal');
const rows = [normal, magic, rare, unique, otherBase, primal];
test('Non-unique includes all three ordinary rarities on the requested base', () => {
  assert.deepEqual(filterListings(rows, { ...defaults, base: 'mail', rarity: 'Non-unique' }), [
    normal,
    magic,
    rare,
  ]);
});
test('Exact unique accepts alternate bases and keeps Primal separate', () => {
  assert.deepEqual(filterListings(rows, { ...defaults, base: 'mail', uniqueId: 'lattice' }), [
    unique,
    otherBase,
  ]);
  assert.deepEqual(filterListings(rows, { ...defaults, uniqueId: primal[1] }), [primal]);
});
test('Emberforged exact search excludes ordinary and unknown variants', () => {
  const ordinary = [...unique, null, {}, 0];
  const forged = [...unique, null, {}, 2];
  const options = { ...defaults, uniqueId: unique[1], emberforged: true };
  assert.deepEqual(filterListings([ordinary, unique, forged], options), [forged]);
});
test('implicit, equipment scope, level and average damage bounds apply together', () => {
  const decoyBase = listing('chest', 'Rare');
  const options = {
    ...defaults,
    implicitBases: new Set(['mail', 'gloves']),
    eligibleBase: (b) => b !== 'gloves',
    minLevel: 80,
    maxLevel: 84,
    modifiers: [
      { label: 'Adds X to Y Physical Damage', ids: ['damage'], axes: [{ value: 11, max: 11 }] },
    ],
  };
  const samples = [
    rare,
    decoyBase,
    otherBase,
    listing('mail', 'Rare', '', [8, 12]),
    listing('mail', 'Rare', '', [8, 14], 79),
  ];
  assert.deepEqual(filterListings(samples, options), [rare]);
});
test('NOT excludes items matching a stat alongside the rarity filter', () => {
  const without = listing('mail', 'Rare');
  without[3] = {};
  const groups = [{ type: 'NOT', rules: [{ ids: ['damage'], min: '', max: '' }] }];
  assert.deepEqual(filterListings([...rows, without], { ...defaults, groups, rarity: 'Rare' }), [
    without,
  ]);
});

test('Core Touched metadata and OCR fragments do not become extra implicits', async () => {
  const { itemImplicitRows } = await import('../pricecheck/listingFilters.mjs');
  const trap = 'Traps set each other off at 40% increased distance';
  const extra = '+12 to maximum Life';
  const rows = itemImplicitRows(
    [trap],
    [
      'Traps set each other off at',
      'increased distance',
      'Core Touched: drops only in the Core. A',
      'rare base with one extra implicit',
      extra,
    ],
  );
  assert.deepEqual(
    rows.map(([, line]) => line),
    [trap, extra],
  );
});

test('socket capacity, socketed runes and native affixes are independent', () => {
  const socketed = [...rare, 2];
  socketed[3] = { 'rune:othala': [2, 0], gems: [2, 0] };
  const empty = [...rare, 2];
  const zero = [...rare, 0];
  const lots = [rare, socketed, empty, zero];
  assert.deepEqual(filterListings(lots, { ...defaults, sockets: '0' }), [zero]);
  assert.deepEqual(filterListings(lots, { ...defaults, sockets: '2' }), [socketed, empty]);
  assert.deepEqual(
    filterListings(lots, {
      ...defaults,
      sockets: '2',
      modifiers: [{ label: 'X × Othala', ids: ['rune:othala'], axes: [{ value: 2 }] }],
    }),
    [socketed],
  );
});

test('origin filters apply to the selected affix and can be temporarily disabled', () => {
  const ordinary = [...rare, 1, {}];
  const crafted = [...rare, 1, { damage: ['Crafted'] }];
  const rule = { ids: ['damage'], origin: 'Crafted', min: '', max: '', tier: '' };
  const group = { type: 'AND', rules: [rule] };
  const lots = [ordinary, crafted];
  assert.deepEqual(filterListings(lots, { ...defaults, groups: [group] }), [crafted]);
  rule.disabled = true;
  assert.deepEqual(filterListings(lots, { ...defaults, groups: [group] }), lots);
  rule.disabled = false;
  group.disabled = true;
  assert.deepEqual(filterListings(lots, { ...defaults, groups: [group] }), lots);
});

test('mixed groups and equipment filters keep inactive rules reusable', () => {
  const match = [...rare, 2, {}];
  const rule = { ids: ['damage'], min: 8, max: 8 };
  const groups = [
    { type: 'AND', rules: [rule] },
    { type: 'NOT', rules: [{ ...rule, min: 9, max: 10 }] },
    { type: 'COUNT', min: 1, max: 1, rules: [rule] },
    { type: 'IF', rules: [{ ...rule, ids: ['missing'] }] },
    { type: 'WEIGHTED SUM', min: 16, max: 16, rules: [{ ...rule, weight: 2 }] },
  ];
  const options = { ...defaults, groups, rarity: 'Rare', sockets: 2, minLevel: 82, maxLevel: 85 };
  assert.deepEqual(filterListings([match, normal], options), [match]);
  groups[1].rules[0].min = 8;
  assert.deepEqual(filterListings([match], options), []);
  groups[1].rules[0].disabled = true;
  assert.deepEqual(filterListings([match], options), [match]);
});

test('historical unique base stays exact and plain listings never use Emberforged prices', () => {
  const ordinary = [...unique, null, {}, 0];
  const forged = [...unique, null, {}, 2];
  const options = { ...defaults, uniqueId: unique[1], legacyIdentityBase: 'mail' };
  assert.deepEqual(filterListings([ordinary, forged, otherBase], options), [ordinary]);
  assert.deepEqual(
    filterListings([ordinary, forged, otherBase], { ...options, emberforged: true }),
    [forged],
  );
});
