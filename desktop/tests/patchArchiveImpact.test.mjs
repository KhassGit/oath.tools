import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { patchArchiveImpact, patchArchiveImpactLabel } from '../guides/patchArchiveImpact.mjs';

const snapshot = JSON.parse(
  readFileSync(new URL('../guides/patch-archive-102-103.json', import.meta.url), 'utf8'),
);
const row = (id, field) => snapshot.changes.find((item) => item.id === id && item.field === field);
const impact = (id, field) => patchArchiveImpact(row(id, field), snapshot);

test('Patch 103: marks the documented changes without treating numeric direction as power', () => {
  assert.equal(impact('grave_reap', 'Minion.LevelDamage'), 'stronger');
  assert.equal(impact('arc', 'From'), 'stronger');
  assert.equal(impact('frost_nova', 'From'), 'stronger');
  assert.equal(impact('spell_n1', 'Mods[EnergyShield,Inc].Value'), 'weaker');
  assert.equal(impact('deadeye_n1', 'Mods[Damage,Inc,Projectile].Value'), 'weaker');
  assert.equal(impact('oath_glass_edge', 'Mods[Life,Inc].Value'), 'stronger');
});

test('unknown, mixed, text and boundaries remain neutral, not stamped as game buffs', () => {
  assert.equal(impact('winter_orb', 'From'), 'neutral');
  assert.equal(impact('summon_zombie', 'From'), 'neutral');
  assert.equal(impact('ancestral_host', 'Text'), 'neutral');
  const example = row('arc', 'From');
  for (const changes of [
    { field: 'Effectiveness' },
    { field: 'SpellMin' },
    { field: 'SpellMax' },
    { field: 'Ids[0]' },
    { file: 'skills.json' },
    { after: 12 },
    { before: '18' },
    { after: Infinity },
  ])
    assert.equal(patchArchiveImpact({ ...example, ...changes }, snapshot), 'neutral');
  assert.equal(
    patchArchiveImpact(example, { ...snapshot, to: { build: 104, hotfix: null } }),
    'neutral',
  );
  assert.equal(
    patchArchiveImpact(example, { ...snapshot, to: { build: 103, hotfix: 1 } }),
    'neutral',
  );
  assert.equal(
    patchArchiveImpact(
      { ...row('spell_n1', 'Mods[EnergyShield,Inc].Value'), id: 'unknown' },
      snapshot,
    ),
    'neutral',
  );
});

test('all three direction labels have four translations', () => {
  for (const label of Object.values(patchArchiveImpactLabel))
    assert.equal(label.split('|').filter(Boolean).length, 4);
});

test('Patch 104 annotates known direct damage multipliers, not descriptions or other builds', () => {
  const versions = { from: { build: 103 }, to: { build: 104, hotfix: null } };
  const change = { table: 'skills', file: 'skills.json', field: 'Effectiveness' };
  const blade = { ...change, id: 'blade_vortex', before: 2.3054, after: 3.45 };
  const cyclone = { ...change, id: 'cyclone', before: 1.3059, after: 2.2 };
  assert.equal(patchArchiveImpact(blade, versions), 'stronger');
  assert.equal(patchArchiveImpact(cyclone, versions), 'stronger');
  assert.equal(patchArchiveImpact({ ...cyclone, before: 2.2, after: 1.3059 }, versions), 'weaker');
  assert.equal(patchArchiveImpact({ ...blade, id: 'unknown' }, versions), 'neutral');
  assert.equal(patchArchiveImpact({ ...blade, field: 'EffectivenessLate' }, versions), 'neutral');
});
