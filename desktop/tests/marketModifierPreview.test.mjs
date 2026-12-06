import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { marketModifierPreview } from '../marketModifierPreview.mjs';

const wiki = JSON.parse(readFileSync(new URL('../guides/cubeItems.json', import.meta.url)));
const ring = wiki.uniques.find((item) => item.id === 'templars_troth');
const unavailable = { text: 'Modifier description unavailable', kind: 'Unique' };
const known = { text: '+9% to all Elemental Resistances', rank: 'T1' };

test('missing exact lines keep known rolls and use separate matching reference ranges', () => {
  const result = marketModifierPreview([known, unavailable, unavailable], ring, ring.base, ring.id);
  assert.deepEqual(result.valid, [known]);
  assert.equal(result.missing, 2);
  assert.equal(result.ranges.length, 4);
  assert.ok(
    result.ranges.every((line) => typeof line === 'string' && !line.includes('unavailable')),
  );
});

test('wrong variant, wrong base, and rares get no invented reference ranges', () => {
  assert.deepEqual(
    marketModifierPreview([unavailable], ring, ring.base, ring.id + '_primal').ranges,
    [],
  );
  assert.deepEqual(marketModifierPreview([unavailable], ring, 'another_base', ring.id).ranges, []);
  assert.deepEqual(marketModifierPreview([unavailable], null, ring.base, ''), {
    valid: [],
    missing: 1,
    ranges: [],
  });
});

test('known roll descriptions automatically take over again after recovery', () => {
  assert.deepEqual(marketModifierPreview([known], ring, ring.base, ring.id), {
    valid: [known],
    missing: 0,
    ranges: [],
  });
});
