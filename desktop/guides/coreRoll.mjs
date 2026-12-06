import rules from './bossRewardsData.mjs';

export const STANDARD_CORE_LAND = 'standard';

export const coreEstimateCaveat = {
  en: 'Unverified estimate with an unconfirmed seal multiplier; excludes Core Pressure.',
  ru: 'Непроверенная оценка с неподтверждённым множителем печатей; Core Pressure не учитывается.',
};

export const coreJackpotSourceNote = {
  en: 'This model uses a bundled base of 16.8%; the public Patch 104.0 tables list 14.7%.',
  ru: 'В этой модели базовый шанс 16,8%; в публичных таблицах патча 104.0 указано 14,7%.',
};

const sigilBoost = (slots) => 1 + slots * 0.25;
export const coreJackpotChance = (slots) => Math.min(1, rules.jackpot * sigilBoost(slots));

// Jackpot categories are mutually exclusive. Separate reward calls can both succeed.
export function coreRoll({ slots, rl, depth, land = STANDARD_CORE_LAND, level }) {
  const rows = new Map();
  function add(id, name, branch, probability) {
    const row = rows.get(id) || { id, name, parts: {}, chance: 0 };
    row.parts[branch] = (row.parts[branch] || 0) + probability;
    rows.set(id, row);
  }
  const boost = sigilBoost(slots);
  const jackpot = coreJackpotChance(slots);
  const total = Object.values(rules.weights).reduce((a, b) => a + b, 0);
  for (const [kind, list] of Object.entries(rules.pools)) {
    if (kind.startsWith('land:')) continue;
    const pool = list.filter((i) =>
      kind === 'primal' ? i[3] <= level : kind !== 'idol_unique' || i[3] <= Math.max(84, level),
    );
    const weight = (i) => (kind === 'dwarven_red' && rl < 150 && i[2] < 1 ? 0 : i[2]);
    const sum = pool.reduce((a, i) => a + weight(i), 0);
    for (const i of pool) {
      const share = weight(i) / sum;
      add(i[0], i[1], 'jackpot', ((jackpot * rules.weights[kind]) / total) * share);
      if (kind === 'primal' && level >= 61) add(i[0], i[1], 'primal', share * rules.corePrimal);
      if (kind === 'deep_forged')
        add(i[0], i[1], 'deep', share * Math.min(1, rules.deepForge * boost));
    }
  }
  // The regional roll is not an ordinary Core roll. Only the selected land can add it.
  const local = rules.pools['land:' + land] || [];
  const regionalChance = Math.min(1, 0.15 * 0.5 * Math.max(1, depth / 100));
  for (const [id, name] of local) add(id, name, 'land', regionalChance / local.length);
  for (const [id, name, min, den] of rules.coreChase)
    add(id, name, 'chase', rl >= min ? 1 / den : 0);
  for (const row of rows.values())
    row.chance = -Math.expm1(Object.values(row.parts).reduce((a, p) => a + Math.log1p(-p), 0));
  return [...rows.values()].sort((a, b) => b.chance - a.chance || a.id.localeCompare(b.id));
}

// Item cards show only modeled routes, not a game-wide 0% for unverified routes.
export function coreExampleSummary(examples, locale) {
  const available = examples.filter(([, row]) => row);
  const regional = available.some(([, row]) => Object.hasOwn(row.parts, 'land'));
  return (regional ? available : available.filter(([land]) => land === STANDARD_CORE_LAND))
    .map(([land, row]) => {
      const rate = Math.max(0, row.chance).toLocaleString(locale, {
        style: 'percent',
        maximumFractionDigits: 4,
      });
      if (!regional) return rate;
      const label =
        land === STANDARD_CORE_LAND
          ? locale === 'ru'
            ? 'Обычное Ядро'
            : 'Standard Core'
          : land.replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      return label + ' · ' + rate;
    })
    .join('; ');
}
