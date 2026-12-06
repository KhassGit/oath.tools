import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchesStatGroups } from '../statGroups.mjs';
import { applyTierChoice, rollBounds } from '../pricecheck/tierChoice.mjs';

test('choosing T1 replaces +53 Strength with the Patch 104 tier range', () => {
  const rule = {
    label: '+X to Strength',
    ids: ['str_flat', 'riven95_str_flat'],
    min: 53,
    max: '',
    tier: '',
  };
  applyTierChoice(rule, 1, 'AND');
  assert.deepEqual(rollBounds(rule, [43, 50]), { min: 43, max: 50 });
  const group = [{ type: 'AND', rules: [rule] }];
  assert.equal(matchesStatGroups({ str_flat: [43] }, group, { str_flat: 1 }), true);
  assert.equal(matchesStatGroups({ riven95_str_flat: [53] }, group), false);
  rule.min = 48;
  assert.deepEqual(rollBounds(rule, [43, 50]), { min: 48, max: 50 });
  assert.equal(matchesStatGroups({ str_flat: [43] }, group, { str_flat: 1 }), false);
  applyTierChoice(rule, '', 'AND');
  assert.equal(rule.exactTier, false);
  assert.deepEqual(rollBounds(rule, [43, 50]), { min: 48, max: '' });
});

test('missing ranges and multivalue modifiers never display invented tier bounds', () => {
  const rule = {
    label: 'Adds X to Y Fire Damage',
    min: 50,
    max: 77,
    extraAxes: [{ min: 20, max: 40 }],
  };
  applyTierChoice(rule, 2, 'AND');
  assert.deepEqual(rollBounds(rule, [3, 5]), { min: '', max: '' });
  assert.deepEqual(rule.extraAxes, [{ min: '', max: '' }]);
  rule.label = 'X% increased Fire Damage';
  rule.extraAxes = [];
  assert.deepEqual(rollBounds(rule, null), { min: '', max: '' });
});

test('weighted rules keep weight and saved manual tier ranges stay manual', () => {
  const rule = { label: 'Fire Resistance', min: 2, max: 4, weight: 3, tier: 2, exactTier: true };
  assert.deepEqual(rollBounds(rule, [1, 5]), { min: 2, max: 4 });
  applyTierChoice(rule, 1, 'WEIGHTED SUM');
  assert.equal(rule.weight, 3);
  assert.deepEqual(rollBounds(rule, [10, 15]), { min: 2, max: 4 });
});
