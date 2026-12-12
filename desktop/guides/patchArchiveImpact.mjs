const earlierScaling = new Map([
  ['arc', 16],
  ['drain_life', 17],
  ['ember_bolt', 16],
  ['frost_nova', 15],
  ['pyre_of_faith', 17],
  ['rime_spark', 16],
]);

const numericIncreases = {
  'skills/skills.json/Minion.LevelDamage': new Set([
    'grave_reap',
    'marrow_lance',
    'summon_skeletons',
  ]),
  'passives/passive_tree.json/Mods[Damage,Inc,Projectile].Value': new Set(['deadeye_n1']),
  'passives/passive_tree.json/Mods[MarkEffect,Inc].Value': new Set([
    'eng_mage_n0',
    'eng_ranger_n0',
  ]),
  'passives/passive_tree.json/Mods[Damage,Inc,Cold,Melee].Value': new Set(['r113_rime_warr_n0']),
  'passives/passive_tree.json/Mods[EnergyShield,Inc].Value': new Set(['spell_n1']),
};

const patch104Multipliers = new Set([
  'blade_vortex',
  'crescent_slash',
  'cyclone',
  'flurry',
  'fuse_arrow',
  'glacial_shards',
  'hallowed_slam',
  'hoarfrost_volley',
  'lightning_arrow',
  'power_shot',
  'rending_slam',
  'shield_charge',
  'thousand_cuts',
  'thunderfall',
  'wheeling_axe',
]);

// Corroborated by the Patch 112 notes; the exact tuple keeps other revisions neutral.
const patch112Fields = new Map([
  ['arrow_rain/EffectivenessLate', [14.3809, 21.57, 'stronger']],
  ['death_coil/EffectivenessLate', [10.87, 16.3, 'stronger']],
  ['grave_call/Cooldown', [2, 6, 'weaker']],
  ['ground_slam/EffectivenessLate', [27, 64.8, 'stronger']],
  ['lightning_arrow/EffectivenessLate', [18, 28.8, 'stronger']],
  ['lightning_arrow/Chains', [3, 4, 'stronger']],
  ['orbiting_hammers/EffectivenessLate', [9.96, 13.446, 'stronger']],
  ['power_shot/Effectiveness', [12.5, 16.9118, 'stronger']],
  ['power_shot/EffectivenessLate', [38.61, 52.2371, 'stronger']],
  ['power_shot/ActionSpeed', [1.15, 0.85, 'weaker']],
  ['split_shot/EffectivenessLate', [57.448, 91.92, 'stronger']],
]);

// Classify the individual archived value, never the overall skill or combat outcome.
export function patchArchiveImpact({ table, file, field, id, before, after }, { from, to }) {
  if (!Number.isFinite(before) || !Number.isFinite(after) || before === after) return 'neutral';

  if (
    table === 'skills' &&
    file === 'skills.json' &&
    from.build === 111 &&
    to.build === 112 &&
    (from.hotfix === null || from.hotfix === 0) &&
    (to.hotfix === null || to.hotfix === 0)
  ) {
    const reviewed = patch112Fields.get(`${id}/${field}`);
    if (reviewed && before === reviewed[0] && after === reviewed[1]) return reviewed[2];
  }

  const key = [table, file, field].join('/');
  if (
    Object.hasOwn(numericIncreases, key) &&
    numericIncreases[key].has(id) &&
    before >= 0 &&
    after >= 0
  )
    return after > before ? 'stronger' : 'weaker';

  if (
    key === 'oath_masteries/oath_masteries.json/Mods[Life,Inc].Value' &&
    id === 'oath_glass_edge' &&
    before <= 0 &&
    after <= 0
  )
    return after > before ? 'stronger' : 'weaker';

  // The field is a direct damage multiplier for these Patch 104 skills.
  // The color applies to this coefficient, not to the full level curve.
  if (
    key === 'skills/skills.json/Effectiveness' &&
    patch104Multipliers.has(id) &&
    from.build === 103 &&
    to.build === 104 &&
    (to.hotfix === null || to.hotfix === 0) &&
    before > 0 &&
    after > 0
  )
    return after > before ? 'stronger' : 'weaker';

  // These six earlier thresholds are corroborated by the Patch 103 announcement.
  // A generic `From` field or a different build cannot show that bonus growth moved earlier.
  if (
    key === 'skills/late2.json/From' &&
    from.build === 102 &&
    to.build === 103 &&
    (to.hotfix === null || to.hotfix === 0) &&
    before === 18 &&
    earlierScaling.get(id) === after
  )
    return 'stronger';

  return 'neutral';
}

export const patchArchiveImpactLabel = {
  stronger: 'Stronger|Усиление|此项增强|이 항목 강화',
  weaker: 'Weaker|Ослабление|此项削弱|이 항목 약화',
  neutral: 'Not rated|Без оценки|未评估|평가 안 함',
};
