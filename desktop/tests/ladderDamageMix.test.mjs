import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ladderDamageMix } from '../ladderDamageMix.mjs';
import { simContextState, withSimSource } from '../ladderSimSource.mjs';

const simSource = { revision: '710', patch: 104 };
const main = { dps: 100, by_type: { Cold: 4.1, Lightning: 95.9 } };
const minion = { dps: 20, by_type: null };
const row = { simSource, sim_skill_damage: { cyclone: main, summon: minion } };

test('uses each skill’s own DPS denominator and leaves missing compositions neutral', () => {
  const [cyclone, summon] = ladderDamageMix(row, 'matches', ['summon', 'cyclone', 'cyclone']);
  assert.equal(cyclone.dps, 100);
  assert.deepEqual(
    cyclone.parts.map(({ type, ratio }) => [type, (ratio * 100).toFixed(1)]),
    [
      ['Cold', '4.1'],
      ['Lightning', '95.9'],
    ],
  );
  assert.equal(summon.dps, 20);
  assert.deepEqual(summon.parts, []);
  assert.deepEqual(ladderDamageMix(row, 'matches', ['summon']), []);
});

test('rejects stale contexts, missing sources, unknown types, and unmatched sums', () => {
  assert.deepEqual(ladderDamageMix(row, 'different', ['cyclone']), []);
  assert.deepEqual(ladderDamageMix(row, 'unknown', ['cyclone']), []);
  assert.deepEqual(ladderDamageMix({ ...row, simSource: null }, 'matches', ['cyclone']), []);
  for (const by_type of [
    { Cold: 60 },
    { Arcane: 100 },
    { Fire: 110, Cold: -10 },
    { Cold: '100' },
  ]) {
    const invalid = { ...row, sim_skill_damage: { cyclone: { dps: 100, by_type } } };
    assert.deepEqual(ladderDamageMix(invalid, 'matches', ['cyclone']), []);
  }
});

test('a live DPS override cannot inherit a shared damage mix or its provenance', () => {
  const provenance = {
    script: { url: 'https://builder.lilshrimper.dev/app.js?v=710', sha256: 'a'.repeat(64) },
    game_data: { apiBuild: 104, sha256: 'b'.repeat(64) },
  };
  const shared = { ...row, sim_dps: 100 };
  const stale = withSimSource(provenance, shared, { sim_dps: 110 });
  assert.equal(stale.sim_skill_damage, null);
  assert.equal(stale.simSource, null);
});

test('shows exact archived golem estimates without guessing their damage types', () => {
  const { profileSkills, profileUpdated, simContext, ...archiveRow } = JSON.parse(
    readFileSync(new URL('./fixtures/ladder-dps-neutral-am3.json', import.meta.url), 'utf8'),
  );
  // Public AM3 SC rank 12, 2026-12-11 03:53 UTC, snapshot 599a22c7eb.
  archiveRow.sim_context = simContext;
  const state = simContextState(archiveRow, profileUpdated);
  assert.equal(state, 'matches');
  const bars = ladderDamageMix(archiveRow, state, profileSkills);
  assert.deepEqual(
    bars.map((bar) => bar.id),
    [
      'summon_venom_golem',
      'summon_bone_golem',
      'summon_flame_golem',
      'summon_ice_golem',
      'summon_storm_golem',
      'summon_skeletons',
    ],
  );
  assert.equal(bars[0].dps, 2296351050.6458464);
  assert.ok(bars.every((bar) => bar.parts.length === 0));
  assert.deepEqual(ladderDamageMix(archiveRow, 'different', profileSkills), []);
});

test('does not open a comparison from one estimate or a missing or malformed mix', () => {
  const fixture = (second) => ({
    simSource,
    sim_skill_damage: { summon: minion, second },
  });
  assert.deepEqual(ladderDamageMix(fixture(minion), 'matches', ['summon', 'summon']), []);
  for (const second of [{ dps: 10 }, { dps: 10, by_type: {} }, { dps: 0, by_type: null }]) {
    assert.deepEqual(ladderDamageMix(fixture(second), 'matches', ['summon', 'second']), []);
  }
});
