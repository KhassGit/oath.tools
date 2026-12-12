import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  compareRuptureProgress,
  compareTormentProgress,
  formatRuptureProgress,
  tormentLevel,
} from '../ladderProgress.mjs';

test('Rupture displays official Riven Tier after RL, without substituting ERT or pins', () => {
  assert.equal(formatRuptureProgress({ rupture_level: 200, riven_tier: 75, ert: 20 }), '200 · T75');
  assert.equal(formatRuptureProgress({ rupture_level: 200, riven_tier: 0 }), '200');
  assert.equal(formatRuptureProgress({ rupture_level: 180, ert: 20, pin_tier: 7 }), '180');
  assert.equal(formatRuptureProgress({ rupture_level: 0 }), '0');
  assert.equal(formatRuptureProgress({ riven_tier: 75 }), '—');
});

test('Rupture sort uses numeric RL, then numeric tier, then ladder rank', () => {
  const rows = [
    { rank: 6, rupture_level: 200, riven_tier: 75 },
    { rank: 1, rupture_level: 200, riven_tier: 10 },
    { rank: 3, rupture_level: 199 },
    { rank: 5, rupture_level: 200, riven_tier: 0 },
    { rank: 4, rupture_level: 200, riven_tier: 75 },
    { rank: 2 },
  ];
  const ranks = (ascending) =>
    [...rows].sort((a, b) => compareRuptureProgress(a, b, ascending)).map(({ rank }) => rank);
  assert.deepEqual(ranks(false), [4, 6, 1, 5, 3, 2]);
  assert.deepEqual(ranks(true), [3, 5, 1, 4, 6, 2]);
});

test('Torment requires an official positive integer from 1 to 20', () => {
  for (const best_torment of [undefined, null, false, 0, '5', -1, 21, 1.5, NaN, Infinity])
    assert.equal(tormentLevel({ best_torment, rupture_level: 200, riven_tier: 100 }), null);
  assert.equal(tormentLevel({ best_torment: 1 }), 1);
  assert.equal(tormentLevel({ best_torment: 20 }), 20);
});

test('Torment sorts numerically, puts unrecorded clears last both ways, and uses rank for ties', () => {
  const rows = [
    { rank: 2, best_torment: 20 },
    { rank: 4, best_torment: 2 },
    { rank: 3, best_torment: 20 },
    { rank: 5, best_torment: 0 },
    { rank: 1 },
  ];
  const ranks = (ascending) =>
    [...rows].sort((a, b) => compareTormentProgress(a, b, ascending)).map(({ rank }) => rank);
  assert.deepEqual(ranks(false), [2, 3, 4, 1, 5]);
  assert.deepEqual(ranks(true), [4, 2, 3, 1, 5]);
});
