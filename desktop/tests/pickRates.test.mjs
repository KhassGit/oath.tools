import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildFacets, createSupportIdResolver, matchesPicks, pickCounts } from '../pickRates.mjs';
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

test('known mixed-case supports use one facet without replacing their exact skill links', () => {
  const canonicalize = createSupportIdResolver(['orbit', 'homeward', 'stormfrost_support', 'echo']);
  const exact = [
    'Orbit',
    'elemental_focus',
    'homeward',
    'repeat_support',
    'woeweaver',
    'zap_support',
  ];
  const hero = {
    main_skill: 'split_shot',
    main_supports: [
      'zap_support',
      'orbit',
      'homeward',
      'repeat_support',
      'woeweaver',
      'stormfrost_support',
    ],
    skill_links: { split_shot: [...exact, 'orbit'], lightning_arrow: ['Echo', 'Unknown_A'] },
  };
  const f = buildFacets(hero, canonicalize);
  const split = { kind: 'skill', id: 'split_shot' };
  const lightning = { kind: 'skill', id: 'lightning_arrow' };
  assert.deepEqual(
    pickCounts([f], 'support', [split]).filter(([id]) => id === 'orbit'),
    [['orbit', 1]],
  );
  assert.ok(matchesPicks(f, [split, { kind: 'support', id: 'orbit' }]));
  assert.ok(matchesPicks(f, [split, { kind: 'support', id: 'Orbit' }]));
  assert.ok(!matchesPicks(f, [split, { kind: 'support', id: 'Orbit', exclude: true }]));
  assert.ok(!matchesPicks(f, [lightning, { kind: 'support', id: 'orbit' }]));
  assert.ok(!matchesPicks(f, [split, { kind: 'support', id: 'stormfrost_support' }]));
  assert.ok(matchesPicks(f, [split, { kind: 'support', id: 'homeward' }]));
  assert.ok(matchesPicks(f, [lightning, { kind: 'support', id: 'Unknown_A' }]));
  assert.ok(!matchesPicks(f, [lightning, { kind: 'support', id: 'unknown_a' }]));
  assert.deepEqual(hero.skill_links.split_shot, [...exact, 'orbit']);
  const summary = buildFacets(
    { main_skill: 'split_shot', main_supports: ['Orbit', 'orbit'] },
    canonicalize,
  );
  assert.deepEqual(pickCounts([summary], 'support', [split]), [['orbit', 1]]);
  const ambiguous = createSupportIdResolver(['mystery', 'Mystery']);
  assert.equal(ambiguous('MYSTERY'), 'MYSTERY');
});

test('support exclusion needs saved links for every selected skill, not gear or a summary', () => {
  const split = { kind: 'skill', id: 'split_shot' };
  const lightning = { kind: 'skill', id: 'lightning_arrow' };
  const noOrbit = { kind: 'support', id: 'orbit', exclude: true };
  const summary = { main_skill: 'split_shot', main_supports: ['homeward'], gear_keys: [] };
  for (const skill_links of [undefined, {}, { split_shot: null }]) {
    const f = buildFacets({ ...summary, skill_links });
    assert.equal(matchesPicks(f, [noOrbit]), false);
    assert.equal(matchesPicks(f, [split, noOrbit]), false);
    assert.equal(matchesPicks(f, [split, { kind: 'support', id: 'homeward' }]), true);
  }
  const exactOther = buildFacets({ ...summary, skill_links: { lightning_arrow: [] } });
  assert.equal(matchesPicks(exactOther, [lightning, noOrbit]), true);
  assert.equal(matchesPicks(exactOther, [split, noOrbit]), false);
  assert.equal(matchesPicks(exactOther, [split, lightning, noOrbit]), false);
  const exactBoth = buildFacets({
    ...summary,
    skill_links: { split_shot: [], lightning_arrow: ['homeward'] },
  });
  assert.equal(matchesPicks(exactBoth, [split, lightning, noOrbit]), true);
  const present = buildFacets(
    { ...summary, skill_links: { split_shot: ['Orbit'] } },
    createSupportIdResolver(['orbit']),
  );
  assert.equal(matchesPicks(present, [split, noOrbit]), false);
});

test('keystone exclusion requires a saved keystone list, including a known empty list', () => {
  const rule = { kind: 'key', id: 'still_blade', exclude: true };
  const gear = { gear_keys: [['ring_base', 'ring_unique']] };
  assert.equal(matchesPicks(buildFacets(gear), [rule]), false);
  assert.equal(matchesPicks(buildFacets({ ...gear, keys: [] }), [rule]), true);
  assert.equal(matchesPicks(buildFacets({ ...gear, keys: ['still_blade'] }), [rule]), false);
});
