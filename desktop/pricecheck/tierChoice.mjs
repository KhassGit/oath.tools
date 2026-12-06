import { isDamageRange } from './listingFilters.mjs';

export function applyTierChoice(rule, tier, groupType) {
  rule.tier = tier;
  rule.exactTier = tier !== '';
  if (groupType === 'WEIGHTED SUM') return;
  if (tier === '') {
    delete rule.useTierBounds;
    return;
  }
  // An explicit choice replaces the scanned roll floor with the catalog tier.
  rule.useTierBounds = true;
  rule.min = '';
  rule.max = '';
  for (const axis of rule.extraAxes || []) {
    axis.min = '';
    axis.max = '';
  }
}

export function rollBounds(rule, bounds) {
  // Display the catalog range without adding a redundant search constraint.
  const defaults =
    rule.useTierBounds && rule.exactTier && !rule.extraAxes?.length && !isDamageRange(rule.label)
      ? bounds
      : null;
  return {
    min: rule.min === '' ? (defaults?.[0] ?? '') : rule.min,
    max: rule.max === '' ? (defaults?.[1] ?? '') : rule.max,
  };
}
