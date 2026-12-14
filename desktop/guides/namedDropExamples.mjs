import { isPinnacleChaseRate } from './dropCardRoutes.mjs';

const examples = [
  ['u200_aegis_of_the_unbowed_saint', 'last_jarl', 'Last Jarl', 'minRL', 'RL'],
  ['u200_mardoths_last_pebble', 'RivenGuardian', 'Riven Guardian', 'minRT', 'Riven Tier'],
];

export function namedDropExamples(catalog) {
  const en = [
    'The named-source table chase_sources113.json defines a separate OneIn roll when the specified boss and level requirements match.',
  ];
  const ru = [
    'В chase_sources113.json задан отдельный бросок OneIn при подходящем боссе и уровне.',
  ];
  for (const [id, source, boss, minKey, level] of examples) {
    const item = catalog.find((row) => row.group === 'Unique' && row.id === id);
    if (!Array.isArray(item?.rates)) continue;
    const rate = item.rates.find(
      (row) => row?.source === source && row.file === 'Items/chase_sources113.json',
    );
    if (
      !Number.isInteger(rate?.oneIn) ||
      rate.oneIn < 1 ||
      !Number.isInteger(rate[minKey]) ||
      rate[minKey] < 1
    )
      continue;
    const chance = (locale) =>
      (1 / rate.oneIn).toLocaleString(locale, {
        style: 'percent',
        maximumFractionDigits: 5,
      });
    const requirement = `${level} ${rate[minKey]}+`;
    if (isPinnacleChaseRate(rate)) {
      en.push(`${item.name}: ${boss} at ${requirement}; current chance not confirmed.`);
      ru.push(`${item.name}: ${boss} на ${requirement}; текущий шанс не подтверждён.`);
      continue;
    }
    en.push(`${item.name}: 1/${rate.oneIn} (${chance('en')}) from ${boss} at ${requirement}.`);
    ru.push(`${item.name}: 1/${rate.oneIn} (${chance('ru')}) с ${boss} на ${requirement}.`);
  }
  en.push('These are the source-table odds before any applicable runtime adjustments.');
  ru.push('Это значения таблицы источников до возможных поправок во время игры.');
  return en.join(' ') + '|' + ru.join(' ');
}
