import test from 'node:test';
import assert from 'node:assert/strict';
import { chartTooltipPosition as place } from '../chartTooltipPosition.mjs';

test('tracks the pointer with the same offset between observations', () => {
  assert.deepEqual(place(40, 50, 180, 45, 600, 400), { left: 54, top: 64 });
  assert.deepEqual(place(46, 61, 180, 45, 600, 400), { left: 60, top: 75 });
});

test('flips at the viewport edge and does not cover the pointer', () => {
  assert.deepEqual(place(590, 396, 180, 45, 600, 400), { left: 396, top: 337 });
  assert.deepEqual(place(0, 0, 180, 45, 600, 400), { left: 14, top: 14 });
});

test('clamps a near-full-width tooltip to safe viewport bounds', () => {
  assert.deepEqual(place(180, 4, 278, 55, 294, 100), { left: 8, top: 18 });
});
