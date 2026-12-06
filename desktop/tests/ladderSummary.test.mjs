import assert from 'node:assert/strict';
import { test } from 'node:test';
import { summarizeClasses, summarizeLadder } from '../ladderSummary.mjs';

test('league summary counts completions and finds independent maxima for known metrics', () => {
  const deepest = { rank: 6, rupture_level: 200, riven_tier: 75, sim_dps: 12, ehp: 9 };
  const guardian = { rank: 1, rupture_level: 200, guardian_dps_median: 5, sim_dps: 7 };
  const defence = { rank: 3, rupture_level: 195, ehp: 13 };
  assert.deepEqual(
    summarizeLadder([
      guardian,
      { rank: 2, rupture_level: 0, guardian_dps_median: 99, ehp: 100 },
      defence,
      deepest,
    ]),
    {
      ranked: 3,
      deepest,
      guardianDps: 5,
      simDps: 12,
      ehp: 13,
      leaders: { guardianDps: guardian, simDps: deepest, ehp: defence },
    },
  );
});

test('missing estimates stay unavailable for a different league or an archive', () => {
  const archived = { rank: 1, rupture_level: 175, sim_dps: 0 };
  assert.deepEqual(summarizeLadder([archived]), {
    ranked: 1,
    deepest: archived,
    guardianDps: null,
    simDps: null,
    ehp: null,
    leaders: { guardianDps: null, simDps: null, ehp: null },
  });
  assert.equal(summarizeLadder([]).deepest, null);
});

test('class percentages use the complete matching cohort and keep absent classes selectable', () => {
  const classes = ['Mage', 'Warrior', 'Ranger'];
  const matching = [
    { class: 'Warrior' },
    { class: 'Mage' },
    { class: 'Warrior' },
    { class: 'Warrior' },
  ];
  assert.deepEqual(summarizeClasses(matching, classes), [
    { id: 'Warrior', count: 3, share: 75 },
    { id: 'Mage', count: 1, share: 25 },
    { id: 'Ranger', count: 0, share: 0 },
  ]);
  assert.deepEqual(summarizeClasses([], classes), [
    { id: 'Mage', count: 0, share: null },
    { id: 'Warrior', count: 0, share: null },
    { id: 'Ranger', count: 0, share: null },
  ]);
});
