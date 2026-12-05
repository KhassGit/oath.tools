import assert from 'node:assert/strict';
import test from 'node:test';
import { formatTooltipRolls } from '../pricecheck/tooltipRolls.mjs';

test('leech affixes lose widened float32 tails while text stays intact', () => {
  for (const resource of ['Energy Shield', 'Life']) {
    assert.equal(
      formatTooltipRolls('0.800000011920929% of Damage Leeched as ' + resource),
      '0.8% of Damage Leeched as ' + resource,
    );
  }
});
test('signs, ranges, small and genuinely precise values are preserved', () => {
  assert.equal(formatTooltipRolls('-0.800000011920929 to +0.8999999761581421%'), '-0.8 to +0.9%');
  assert.equal(formatTooltipRolls('0.30000000000000004 sec'), '0.3 sec');
  assert.equal(formatTooltipRolls(Math.fround(0.00000042).toFixed(25) + '%'), '0.00000042%');
  for (const value of [
    '0.0000000123456789%',
    '1.23456789012345%',
    '0.015625%',
    'T1',
    '84',
    'v1.4.233',
    'ID_0.800000011920929',
    '0.800000011920929e-9',
  ]) {
    assert.equal(formatTooltipRolls(value), value);
  }
});
