const routeNames = {
  Core: 'Core Guardian',
  Pinnacle: 'Any Pinnacle boss',
  RivenGuardian: 'Riven Guardian',
  RivenLord: 'Riven Lord',
  ash_tyrant: 'Ash Tyrant',
  blood_regent: 'Blood Regent',
  last_jarl: 'Last Jarl',
  void_archon: 'Void Archon',
};
const oathborn = 'Oathborn';

const bin = (en, ru) => en + '|' + ru;
const number = (n, locale) => n.toLocaleString(locale);
const ratio = (n) => bin('1 in ' + number(n, 'en'), '1 из ' + number(n, 'ru'));
const unknown = 'Exact chance not confirmed|Точный шанс не подтверждён';

// Patch 114 changed Pinnacle chase rewards without publishing item-specific effective odds.
const pinnacleChaseSources = new Set([
  'Pinnacle',
  'ash_tyrant',
  'blood_regent',
  'last_jarl',
  'void_archon',
]);
export const pinnacleChaseChanceUnknown =
  'Current chance not confirmed|Текущий шанс не подтверждён|当前掉率未确认|현재 확률 미확인';

export function isPinnacleChaseRate(rate) {
  return rate?.file === 'Items/chase_sources113.json' && pinnacleChaseSources.has(rate.source);
}

function numericConditions({ minRL, belowRL, minRT }) {
  const conditions = [];
  if (minRL) {
    const level = belowRL ? minRL + '–' + (belowRL - 1) : minRL + '+';
    conditions.push(bin('Rupture Level ' + level, 'Уровень разлома ' + level));
  }
  if (minRT) conditions.push(bin('Riven Tier ' + minRT + '+', 'Ривен-тир ' + minRT + '+'));
  return conditions;
}

function pinnacleMode(rate, bossLocations) {
  if (rate.file !== 'Rifts/pinnacle91.json') return [];
  if (rate.belowRL) return ['Normal Pinnacle|Обычный Pinnacle'];
  const summit = bossLocations[rate.source]?.uberNeedTier;
  return [
    'Uber Pinnacle|Uber Pinnacle',
    ...(Number.isSafeInteger(summit) && summit > 0
      ? [bin('Summit: clear RT ' + summit, 'Вершина: пройти RT ' + summit)]
      : []),
  ];
}

export function buildDropRoutes(id, sourceLines, rates, bossLocations = {}) {
  const fixed = rates.map((rate) => ({
    label: routeNames[rate.source] || rate.source,
    conditions: [...numericConditions(rate), ...pinnacleMode(rate, bossLocations)],
    chance: isPinnacleChaseRate(rate)
      ? pinnacleChaseChanceUnknown
      : rate.oneIn
        ? ratio(rate.oneIn)
        : bin(
            (rate.chance * 100).toLocaleString('en') + '%',
            (rate.chance * 100).toLocaleString('ru') + '%',
          ),
    unit: isPinnacleChaseRate(rate)
      ? 'Separate Pinnacle chase roll|Отдельный бросок редкой награды Pinnacle|巅峰稀有奖励独立判定|별도 피나클 희귀 보상 판정'
      : rate.file === 'Rifts/pinnacle91.json'
        ? 'Boss exclusive reward roll|Бросок эксклюзивной награды босса'
        : 'Per eligible kill|За подходящее убийство',
  }));
  const routes = [...fixed];
  for (const raw of sourceLines) {
    const [label, ...qualifiers] = raw.split('|')[0].split(' · ');
    const hasSameNamedRoll = fixed.some((entry) => entry.label === label);
    if (qualifiers.some((part) => part.startsWith('1/'))) continue;
    if (hasSameNamedRoll && qualifiers.every((p) => /^RL \d+\+$/.test(p))) continue;
    if (label === oathborn) {
      const stride = id === 'oathborn_stride_of_the_first_oath';
      routes.push({
        label,
        conditions: ['Rupture Level 100+|Уровень разлома 100+', 'Any enemy|Любой противник'],
        chance: stride ? ratio(200000) : unknown,
        unit: stride
          ? 'Per Guardian kill · in-game tooltip|За убийство стража · подсказка игры'
          : 'Guardians have 100× the chance of a normal monster|У стражей шанс в 100 раз выше, чем у обычного монстра',
      });
      continue;
    }
    const detail = qualifiers.find((p) => p === 'jackpot' || p === 'wave chest');
    const conditions =
      detail === 'jackpot'
        ? ['Jackpot reward|Награда джекпота']
        : detail === 'wave chest'
          ? ['Wave chest reward|Награда из сундука за волны']
          : qualifiers.some((p) => p === 'Guardian')
            ? ['Guardian kill|Убийство стража']
            : qualifiers.filter((p) => /^RL \d+\+$/.test(p)).map((p) => bin(p, p));
    routes.push({
      label,
      conditions,
      chance: '',
      note: qualifiers.some((p) => p.includes('weight'))
        ? raw
            .split('|')
            .map((v) => v.split(' · ').slice(1).join(' · '))
            .join('|')
        : '',
    });
  }
  return routes;
}
