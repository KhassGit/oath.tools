import assert from 'node:assert/strict';
import { test } from 'node:test';
import { simContextState, withSimSource } from '../ladderSimSource.mjs';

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
  assert.equal(simContextState(withSimSource(provenance, historical)), 'matches');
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
