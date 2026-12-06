import { compareRuptureProgress } from './ladderProgress.mjs';

// Use the full filtered cohort, before sorting or pagination.
export function summarizeClasses(heroes, classes) {
  const counts = new Map();
  for (const hero of heroes) counts.set(hero.class, (counts.get(hero.class) ?? 0) + 1);
  return classes
    .map((id) => {
      const count = counts.get(id) ?? 0;
      return { id, count, share: heroes.length ? (100 * count) / heroes.length : null };
    })
    .sort((a, b) => b.count - a.count);
}

export function summarizeLadder(heroes) {
  const summary = { ranked: 0, deepest: null, guardianDps: null, simDps: null, ehp: null };
  const leaders = { guardianDps: null, simDps: null, ehp: null };
  for (const hero of heroes) {
    if (!Number.isInteger(hero.rupture_level) || hero.rupture_level <= 0) continue;
    summary.ranked++;
    if (!summary.deepest || compareRuptureProgress(hero, summary.deepest, false) < 0)
      summary.deepest = hero;

    for (const [metric, key] of [
      ['guardianDps', 'guardian_dps_median'],
      ['simDps', 'sim_dps'],
      ['ehp', 'ehp'],
    ]) {
      const value = hero[key];
      if (Number.isFinite(value) && value > (summary[metric] ?? 0)) {
        summary[metric] = value;
        leaders[metric] = hero;
      }
    }
  }
  return { ...summary, leaders };
}
