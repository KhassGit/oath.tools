import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeLatestLadderRow, simContextState, withSimSource } from '../ladderSimSource.mjs';
import { summarizeLadder } from '../ladderSummary.mjs';
import { buildFacets, createSupportIdResolver, matchesPicks, pickCounts } from '../pickRates.mjs';

const provenance = {
  script: { url: 'https://builder.lilshrimper.dev/app.js?v=725', sha256: 'a'.repeat(64) },
  game_data: { apiBuild: 105, sha256: 'b'.repeat(64) },
};
const path = 'builds/am2-sc-trade/Ranger/abc123.json';
const shared = Object.freeze({
  hero: 'abc123',
  rank: 6,
  rupture_level: 200,
  has_build: true,
  build: path,
  updated_at: '2026-12-07T08:58:00Z',
  guardian_dps_median: 120,
  main_skill: 'bolt',
  main_supports: ['echo'],
  worn: ['ring_unique'],
  gear_keys: [['ring_base', 'ring_unique']],
  gear_forge: ['normal'],
  skill_links: { bolt: ['echo'] },
  bases: ['ring_base'],
  gems: ['bolt', 'echo'],
  keys: ['still_blade'],
  sim_dps: 200,
  sim_skill: 'bolt',
  sim_skill_damage: { bolt: 200 },
  sim_stats: { Attack: [] },
  ehp: 500,
  sim_context: { profile_updated_at: '2026-12-07T08:58:00Z', rupture_level: 200 },
  profile_archive: 'archived-checksum',
  archive_state: 'saved',
});
const standings = {
  hero: shared.hero,
  rank: 4,
  rupture_level: 200,
  updated_at: '2026-12-07T14:18:00Z',
};

test('Latest does not reuse Guardian, simulated damage or gear without the same published path', () => {
  for (const live of [
    { ...standings, has_build: false, build: null },
    { ...standings, has_build: true, build_pending: true },
    { ...standings, has_build: true, build: 'builds/am2-sc-trade/Ranger/abc456.json' },
  ]) {
    const row = mergeLatestLadderRow(provenance, shared, live);
    assert.equal(row.rank, 4);
    assert.equal(buildFacets(row), null);
    const summary = summarizeLadder([row]);
    assert.deepEqual([summary.guardianDps, summary.simDps, summary.ehp], [null, null, null]);
    for (const field of [
      'profile_archive',
      'worn',
      'gear_forge',
      'main_skill',
      'main_supports',
      'sim_stats',
    ]) {
      assert.equal(Object.hasOwn(row, field), false, field);
    }
    assert.equal(row.savedGearFields, undefined);
    assert.equal(row.simSource, null);
    assert.equal(row.sim_context, null);
  }
});

test('same-path standings lag keeps dated enrichment but owns measurements and nullable fields', () => {
  const live = { ...standings, has_build: true, build: path, main_skill: 'shuriken' };
  const row = mergeLatestLadderRow(provenance, shared, live);
  assert.equal(row.main_skill, 'shuriken');
  assert.equal(row.main_supports, undefined);
  assert.equal(row.guardian_dps_median, undefined);
  assert.deepEqual(row.simSource, { revision: '725', patch: 105 });
  assert.equal(row.sim_dps, 200);
  assert.equal(row.ehp, 500);
  assert.equal(simContextState(row), 'unknown');
  assert.equal(simContextState(row, shared.updated_at), 'matches');
  assert.equal(matchesPicks(buildFacets(row), [{ kind: 'unique', id: 'ring_unique' }]), true);
  assert.equal(row.profile_archive, undefined);
  assert.deepEqual(row.savedGearFields, ['worn', 'gear_keys']);
  assert.equal(
    mergeLatestLadderRow(provenance, shared, { ...live, guardian_dps_median: 130 })
      .guardian_dps_median,
    130,
  );
});

test('a replaced gear input is not labelled as saved alongside other saved inputs', () => {
  const live = { ...standings, has_build: true, build: path, gear_keys: [['ring_base', null]] };
  const row = mergeLatestLadderRow(provenance, shared, live);
  assert.deepEqual(row.savedGearFields, ['worn']);
  assert.equal(matchesPicks(buildFacets(row), [{ kind: 'unique', id: 'ring_unique' }]), false);
  assert.equal(
    mergeLatestLadderRow(provenance, shared, { ...live, worn: [] }).savedGearFields,
    undefined,
  );
});

test('the immutable/archive-only row retains its own measurement, build and provenance', () => {
  const row = withSimSource(provenance, shared);
  assert.equal(row.guardian_dps_median, 120);
  assert.equal(row.profile_archive, 'archived-checksum');
  assert.equal(row.savedGearFields, undefined);
  assert.equal(simContextState(row), 'matches');
  assert.equal(matchesPicks(buildFacets(row), [{ kind: 'unique', id: 'ring_unique' }]), true);
});

test('Sim DPS provenance does not match distinct saved profiles within a millisecond', () => {
  const updated_at = '2026-12-14T08:05:46.569896Z';
  const recorded = '2026-12-14T08:05:46.569895Z';
  assert.equal(Date.parse(updated_at), Date.parse(recorded));
  const row = {
    ...shared,
    updated_at,
    sim_context: { ...shared.sim_context, profile_updated_at: recorded },
  };
  assert.equal(simContextState(row), 'unknown');
  assert.equal(simContextState(row, updated_at), 'different');
  assert.equal(simContextState(row, '2026-12-14T11:05:46.5698950+03:00'), 'matches');
  assert.equal(simContextState(row, 'unknown'), 'unknown');
  assert.equal(simContextState({ ...row, rupture_level: 199 }, recorded), 'different');
});

test('Latest does not let saved links erase a live support or create a mixed-source pair', () => {
  const skill = 'split_shot';
  const recorded = { ...shared, main_skill: skill, skill_links: { [skill]: ['repeat'] } };
  const live = {
    ...standings,
    has_build: true,
    build: path,
    main_skill: skill,
    main_supports: ['Orbit', 'homeward'],
  };
  const resolve = createSupportIdResolver(['orbit', 'homeward', 'repeat']);
  const facets = (row) => buildFacets(row, resolve);
  const scope = { kind: 'skill', id: skill };
  const orbit = { kind: 'support', id: 'orbit' };
  const homeward = { kind: 'support', id: 'homeward' };
  const repeat = { kind: 'support', id: 'repeat' };
  const noOrbit = { ...orbit, exclude: true };
  const latest = facets(mergeLatestLadderRow(provenance, recorded, live));
  assert.equal(matchesPicks(latest, [scope, orbit]), true);
  assert.equal(matchesPicks(latest, [scope, noOrbit]), false);
  assert.equal(matchesPicks(latest, [noOrbit]), false);
  assert.equal(matchesPicks(latest, [scope, orbit, homeward]), true);
  assert.equal(matchesPicks(latest, [scope, orbit, repeat]), false);
  assert.equal(matchesPicks(latest, [scope, repeat]), true);
  assert.equal(
    matchesPicks(latest, [scope, orbit, { kind: 'support', id: 'pierce', exclude: true }]),
    false,
  );
  assert.deepEqual(pickCounts([latest], 'support', [scope, orbit]), [
    ['homeward', 1],
    ['orbit', 1],
  ]);
  const archive = facets(withSimSource(provenance, recorded));
  assert.equal(matchesPicks(archive, [scope, orbit]), false);
  assert.equal(matchesPicks(archive, [scope, noOrbit]), true);
  const liveOnly = facets(mergeLatestLadderRow(provenance, undefined, live));
  assert.equal(matchesPicks(liveOnly, [scope, orbit]), true);
  assert.equal(matchesPicks(liveOnly, [scope, noOrbit]), false);
});
