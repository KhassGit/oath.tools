import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildFacets, matchesPicks, pickCounts } from '../pickRates.mjs';
test('one vote per profile and only supports linked to the selected skill', () => {
  const f = buildFacets({
    gear_keys: [
      ['ring', 'unique'],
      ['ring', 'unique'],
    ],
    skill_links: { slam: ['cold', 'cold'], dash: ['speed'] },
  });
  const selected = [{ kind: 'skill', id: 'slam', exclude: false }];
  assert.deepEqual(pickCounts([f], 'support', selected), [['cold', 1]]);
  assert.deepEqual(pickCounts([f], 'item'), [['unique', 1]]);
  assert.equal(
    matchesPicks(f, [...selected, { kind: 'support', id: 'speed', exclude: true }]),
    true,
  );
  assert.equal(
    matchesPicks(f, [...selected, { kind: 'item', id: 'unique', exclude: true }]),
    false,
  );
  assert.equal(buildFacets({}), null);
});

test('main and other skill votes follow the DPS skill of each character', () => {
  const snapshot = {
    gear_keys: [],
    main_skill: 'slam',
    skill_links: { slam: ['area'], bolt: ['cold'], dash: ['speed'] },
  };
  const simulated = buildFacets({ ...snapshot, sim_skill: 'bolt', sim_dps: 120 });
  const reported = buildFacets(snapshot);
  assert.deepEqual(pickCounts([simulated, reported], 'main'), [
    ['bolt', 1],
    ['slam', 1],
  ]);
  assert.deepEqual([...simulated.other], ['slam', 'dash']);
  assert.equal(matchesPicks(simulated, [{ kind: 'skill', id: 'slam', exclude: false }]), true);
  assert.equal(matchesPicks(simulated, [{ kind: 'main', id: 'slam', exclude: false }]), false);
  assert.deepEqual(
    pickCounts([simulated], 'support', [{ kind: 'main', id: 'bolt', exclude: false }]),
    [['cold', 1]],
  );
  assert.equal(matchesPicks(reported, [{ kind: 'other', id: 'slam', exclude: false }]), false);
});

test('known skills survive a missing equipment index without assuming gear is absent', () => {
  const skill = 'blade_vortex';
  for (const row of [
    { main_skill: skill },
    { main_skill: 'shuriken_fan', sim_skill: skill, sim_dps: 120 },
    { main_skill: skill, gear_keys: null },
  ]) {
    const f = buildFacets(row);
    assert.deepEqual(pickCounts([f], 'main'), [[skill, 1]]);
    assert.equal(matchesPicks(f, [{ kind: 'main', id: skill, exclude: false }]), true);
    assert.equal(matchesPicks(f, [{ kind: 'main', id: skill, exclude: true }]), false);
    assert.equal(matchesPicks(f, [{ kind: 'other', id: 'flurry', exclude: true }]), false);
    assert.equal(matchesPicks(f, [{ kind: 'item', id: 'helm', exclude: true }]), false);
  }
  const knownEmpty = buildFacets({ main_skill: skill, gear_keys: [] });
  assert.equal(matchesPicks(knownEmpty, [{ kind: 'item', id: 'helm', exclude: true }]), true);
});
