import { sameLadderTimestamp } from './ladderWayback.mjs';

// These are the fields added by the equipment and simulation collectors.
const buildEnrichment = [
  'worn',
  'bases',
  'gems',
  'keys',
  'gear_keys',
  'gear_forge',
  'skill_links',
  'sim_dps',
  'sim_skill',
  'sim_skill_damage',
  'sim_stats',
  'sim_context',
  'ehp',
];

export function liveBuildPath(row) {
  return row?.has_build === true && typeof row.build === 'string' && row.build ? row.build : null;
}

export function mergeLatestLadderRow(provenance, shared, live) {
  const path = liveBuildPath(live);
  // Official standings own their fields, including omitted measurements.
  // Reuse only collector output tied to the same published profile path.
  const enrichment =
    path && path === liveBuildPath(shared)
      ? Object.fromEntries(
          buildEnrichment
            .filter((key) => Object.hasOwn(shared, key))
            .map((key) => [key, shared[key]]),
        )
      : undefined;
  const row = withSimSource(provenance, enrichment, live);
  // A mutable path ties the snapshot to this character, not to the current
  // standings revision. Label only the matching inputs actually kept.
  const savedGearFields = ['worn', 'gear_keys'].filter(
    (field) => Array.isArray(enrichment?.[field]) && !Object.hasOwn(live, field),
  );
  const savedSkillLinks = Boolean(enrichment?.skill_links) && !Object.hasOwn(live, 'skill_links');
  return {
    ...row,
    ...(savedGearFields.length ? { savedGearFields } : {}),
    ...(savedSkillLinks ? { savedSkillLinks } : {}),
  };
}

export function withSimSource(provenance, shared, live) {
  const row = { ...shared, ...live };
  const script = provenance?.script;
  const data = provenance?.game_data;
  const revision = /^https:\/\/builder\.lilshrimper\.dev\/app\.js\?v=(\d+)$/.exec(script?.url)?.[1];
  const hash = /^[a-f0-9]{64}$/i;
  const fromShared = shared?.sim_dps != null && !Object.hasOwn(live ?? {}, 'sim_dps');
  return {
    ...row,
    ...(fromShared && !Object.hasOwn(live ?? {}, 'sim_skill_damage')
      ? {}
      : { sim_skill_damage: null }),
    sim_context:
      (shared?.sim_dps != null || shared?.ehp != null) &&
      !Object.hasOwn(live ?? {}, 'sim_dps') &&
      !Object.hasOwn(live ?? {}, 'ehp')
        ? (shared.sim_context ?? null)
        : null,
    simSource:
      fromShared &&
      revision &&
      hash.test(script?.sha256) &&
      hash.test(data?.sha256) &&
      Number.isSafeInteger(data?.apiBuild) &&
      data.apiBuild > 0
        ? { revision, patch: data.apiBuild }
        : null,
  };
}

// Use the simulator's recorded game-data patch, not the snapshot date or a
// measured Guardian result. This labels the boundary; it never converts DPS.
export function simDpsScale(row) {
  if (!Number.isFinite(row?.sim_dps) || row.sim_dps <= 0) return null;
  const patch = row.simSource?.patch;
  if (!Number.isSafeInteger(patch) || patch <= 0) return null;
  return patch < 110 ? 'before-110' : 'from-110';
}

// The simulator receives a separate profile payload. A standings timestamp or
// the presence of a Builder revision never proves which equipment was used.
export function simContextState(row, displayedProfileTime) {
  const inputs = row?.sim_context;
  if (!inputs) return 'unknown';
  const recordedAt = inputs.profile_updated_at;
  const hasLoadedProfile = displayedProfileTime !== undefined;
  const displayedAt = hasLoadedProfile ? displayedProfileTime : row?.updated_at;
  const bothLevelsKnown =
    Number.isSafeInteger(inputs.rupture_level) && Number.isSafeInteger(row?.rupture_level);
  if (bothLevelsKnown && inputs.rupture_level !== row.rupture_level) return 'different';
  if (!Number.isFinite(Date.parse(recordedAt)) || !Number.isFinite(Date.parse(displayedAt)))
    return 'unknown';
  // A ranking row can be refreshed without an equipment export. A mismatch
  // with the row timestamp alone cannot establish that the equipment changed.
  if (!sameLadderTimestamp(recordedAt, displayedAt))
    return hasLoadedProfile ? 'different' : 'unknown';
  return bothLevelsKnown ? 'matches' : 'unknown';
}
