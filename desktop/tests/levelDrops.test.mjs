import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from '../guides/dropCatalog.json' with { type: 'json' };
import { levelDrops } from '../guides/levelDrops.mjs';
test('chase-source thresholds include their boundary and retain encounter restrictions', () => {
  const has = (rl, rt, id) => levelDrops(catalog, rl, rt).find((row) => row.item.id === id);
  const jarl = 'u200_aegis_of_the_unbowed_saint';
  assert.equal(has(169, 0, jarl), undefined);
  assert.equal(has(170, 0, jarl).rate.source, 'last_jarl');
  const heart = 'u200_the_wyrmling_s_second_heart';
  assert.equal(has(199, 50, heart), undefined);
  assert.equal(has(200, 49, heart), undefined);
  assert.ok(has(200, 50, heart).rate.land);
  assert.ok(levelDrops(catalog, 200, 50).some((row) => row.rate.siege));
});
