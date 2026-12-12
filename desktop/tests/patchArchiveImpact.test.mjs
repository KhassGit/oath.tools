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

test('Patch 112 rates individual changes, including damage and speed on the same skill', () => {
  const versions = { from: { build: 111, hotfix: null }, to: { build: 112, hotfix: null } };
  const check = (id, field, before, after, data = versions) =>
    patchArchiveImpact({ table: 'skills', file: 'skills.json', id, field, before, after }, data);
  assert.equal(check('grave_call', 'Cooldown', 2, 6), 'weaker');
  assert.equal(check('ground_slam', 'EffectivenessLate', 27, 64.8), 'stronger');
  assert.equal(check('power_shot', 'Effectiveness', 12.5, 16.9118), 'stronger');
  assert.equal(check('power_shot', 'EffectivenessLate', 38.61, 52.2371), 'stronger');
  assert.equal(check('power_shot', 'ActionSpeed', 1.15, 0.85), 'weaker');
  assert.equal(check('lightning_arrow', 'Chains', 3, 4), 'stronger');

  assert.equal(check('caustic_arrow', 'Effectiveness', 4.4675, 3.44), 'neutral');
  assert.equal(check('caustic_arrow', 'EffectivenessLate', 56.875, 59.1216), 'neutral');
  assert.equal(check('ns103_elemental_echo', 'Description', 'old', 'new'), 'neutral');
  assert.equal(check('grave_call', 'Cooldown', 2, 5), 'neutral');
  assert.equal(
    check('grave_call', 'Cooldown', 2, 6, {
      ...versions,
      to: { build: 112, hotfix: 1 },
    }),
    'neutral',
  );
  assert.equal(
    check('grave_call', 'Cooldown', 2, 6, {
      ...versions,
      from: { build: 110, hotfix: null },
    }),
    'neutral',
  );
});
