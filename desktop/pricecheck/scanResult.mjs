import { damageAverage, isDamageRange } from './listingFilters.mjs';

export function scannedModifiers(data, current) {
  const previous = data.background ? new Map(current.map((mod) => [mod.label, mod])) : new Map();
  return Object.entries(data.mods).map(([label, ids]) => {
    const vals = (data.rolls[label] || []).map(Number),
      old = previous.get(label);
    const count = isDamageRange(label) ? 1 : Math.max(1, vals.length, /\bY\b/.test(label) ? 2 : 1);
    return {
      label,
      ids,
      vals,
      runeEffects: data.socketInfo?.effects?.[label.replace(/^X × /, '').toLowerCase()],
      origin:
        data.origins?.[label] ||
        (data.tiers?.[label]?.[0] === 'T0' && ids.some((id) => id.startsWith('riven95_'))
          ? 'Riven'
          : data.uid &&
              ids.some((id) => id.startsWith(data.uid + '/unique:')) &&
              !data.tiers?.[label]
            ? 'Unique'
            : ''),
      side: data.sides?.[label],
      tier: data.tiers?.[label],
      axes:
        old?.axes ||
        Array.from({ length: count }, (_, i) => ({
          value: isDamageRange(label) ? damageAverage(vals) : (vals[i] ?? 0),
          max: undefined,
          disabled: true,
        })),
    };
  });
}

export function priceByIdentity({ uid, base = '', rarity }) {
  return Boolean(uid) || (!['Rare', 'Magic'].includes(rarity) && /^(?:rune_|matpack_)/.test(base));
}

function hasObservedTier(rule, tier) {
  return rule.observedTier?.[0]?.replace(/^[≈?]/, '') === tier;
}

export function selectRareTierZero(rules, rarity) {
  if (rarity !== 'Rare') return;
  const tierZero = rules.filter((rule) => hasObservedTier(rule, 'T0'));
  if (!tierZero.length) return;
  for (const rule of rules) {
    rule.disabled = !tierZero.includes(rule);
    if (!rule.disabled) {
      rule.tier = 0;
      rule.exactTier = true;
    }
  }
}

/** Conservative starting comps on high-grade Rare bases, not a market price claim. */
const premiumComparisonAffixes = new Set([
  'skill_level',
  'skill_level_bow',
  'skill_level_2h',
  'move_speed',
  'attack_speed_local',
  'cast_speed',
  'cast_speed_2h',
  'crit_local',
  'life',
  'defence_inc',
]);
export function selectInitialPriceCheckRules(rules, item) {
  // Keep the existing Riven isolation even on a premium base.
  if (item.rarity !== 'Rare') return;
  if (rules.some((rule) => hasObservedTier(rule, 'T0'))) {
    selectRareTierZero(rules, item.rarity);
    return;
  }
  if (!Number.isInteger(item.baseGrade) || item.baseGrade < 90 || item.baseGrade > 100) return;
  for (const rule of rules) {
    const isUsefulT1 =
      !rule.implicit &&
      ['Prefix', 'Suffix'].includes(rule.side) &&
      hasObservedTier(rule, 'T1') &&
      rule.ids?.length > 0 &&
      rule.ids.every((id) => premiumComparisonAffixes.has(id.replace(/^riven95_/, '')));
    rule.disabled = !isUsefulT1;
    if (isUsefulT1) {
      // Keep at least this tier (a stronger T0 may still be a comparable).
      rule.tier = 1;
    }
  }
}
