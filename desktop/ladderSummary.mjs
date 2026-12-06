import { compareRuptureProgress } from './ladderProgress.mjs';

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
