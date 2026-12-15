import assert from 'node:assert/strict';
import { test } from 'node:test';
import { simContextState, simDpsScale, withSimSource } from '../ladderSimSource.mjs';

const provenance = {
  script: { url: 'https://builder.lilshrimper.dev/app.js?v=692', sha256: 'a'.repeat(64) },
  game_data: { apiBuild: 102, sha256: 'b'.repeat(64) },
};
const shared = { sim_dps: 200, guardian_dps_median: 120 };

test('only a same-snapshot estimate carries the recorded source through a live refresh', () => {
  const source = { revision: '692', patch: 102 };
  assert.deepEqual(withSimSource(provenance, shared).simSource, source);
  assert.deepEqual(withSimSource(provenance, shared, { guardian_dps_median: 130 }), {
    sim_dps: 200,
    guardian_dps_median: 130,
    sim_context: null,
    simSource: source,
  });
  assert.equal(withSimSource(provenance, shared, { sim_dps: 300 }).simSource, null);
  assert.equal(withSimSource(provenance, shared, { sim_dps: null }).simSource, null);
});

test('older archives and incomplete provenance do not inherit a revision', () => {
  assert.equal(withSimSource(undefined, shared).simSource, null);
  assert.equal(withSimSource({ ...provenance, game_data: null }, shared).simSource, null);
  assert.equal(withSimSource(provenance, undefined, { guardian_dps_median: 120 }).simSource, null);
});

test('a late standings update cannot silently present an older estimate as the current build', () => {
  const historical = {
    ...shared,
    ehp: 500,
    sim_skill: 'alpha',
    main_skill: 'alpha',
    rupture_level: 180,
    updated_at: '2026-12-05T11:00:00Z',
    sim_context: { profile_updated_at: '2026-12-05T11:00:00.000Z', rupture_level: 180 },
  };
  assert.equal(simContextState(withSimSource(provenance, historical)), 'unknown');
  assert.equal(
    simContextState(withSimSource(provenance, historical), historical.updated_at),
    'matches',
  );
  const current = withSimSource(provenance, historical, {
    main_skill: 'beta',
    rupture_level: 200,
    updated_at: '2026-12-05T12:00:00Z',
    guardian_dps_median: 130,
  });
  assert.equal(current.sim_skill, 'alpha');
  assert.equal(current.guardian_dps_median, 130);
  assert.equal(simContextState(current), 'different');
  const rankRefreshOnly = withSimSource(provenance, historical, {
    updated_at: '2026-12-05T12:00:00Z',
  });
  assert.equal(simContextState(rankRefreshOnly), 'unknown');
  assert.equal(simContextState(rankRefreshOnly, historical.updated_at), 'matches');
  assert.equal(
    simContextState(withSimSource(provenance, historical), '2026-12-05T12:00:00Z'),
    'different',
  );
  assert.equal(simContextState(withSimSource(provenance, shared)), 'unknown');
  assert.equal(
    withSimSource(provenance, historical, { sim_dps: 300, sim_context: historical.sim_context })
      .sim_context,
    null,
  );
  assert.equal(
    simContextState(withSimSource(provenance, { ...historical, sim_dps: null }), 'invalid'),
    'unknown',
  );
});

test('archived estimates label the Patch 110 boundary without converting stored values', () => {
  const estimate = (patch, revision, sim_dps) =>
    withSimSource(
      {
        script: {
          ...provenance.script,
          url: 'https://builder.lilshrimper.dev/app.js?v=' + revision,
        },
        game_data: { ...provenance.game_data, apiBuild: patch },
      },
      Object.freeze({ rank: 5, sim_dps, ehp: 32778, guardian_dps_median: 120 }),
    );
  // Matched public profile from two archived snapshots, 107/r745 and 110/r761.
  const before = estimate(107, 745, 4871702);
  const after = estimate(110, 761, 243585124);
  Object.freeze(before);
  Object.freeze(after);
  assert.equal(simDpsScale(before), 'before-110');
  assert.equal(simDpsScale(after), 'from-110');
  assert.equal(simDpsScale(estimate(109, 745, 1)), 'before-110');
  assert.equal(simDpsScale(estimate(111, 761, 1)), 'from-110');
  assert.equal(before.sim_dps, 4871702);
  assert.equal(after.sim_dps, 243585124);
  for (const row of [before, after]) {
    assert.equal(row.rank, 5);
    assert.equal(row.ehp, 32778);
    assert.equal(row.guardian_dps_median, 120);
  }
});

test('missing simulation provenance is never inferred from dates or other metrics', () => {
  const otherMetrics = {
    saved_on_build: 110,
    updated_at: '2026-12-10T00:00:00Z',
    guardian_dps_median: 100,
    ehp: 200,
  };
  assert.equal(simDpsScale(otherMetrics), null);
  assert.equal(simDpsScale({ ...otherMetrics, sim_dps: 10 }), null);
  assert.equal(simDpsScale({ ...otherMetrics, sim_dps: 10, simSource: { patch: '110' } }), null);
  assert.equal(simDpsScale({ ...otherMetrics, sim_dps: 0, simSource: { patch: 110 } }), null);
});
