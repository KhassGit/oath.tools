import gear from './cubeItems.json';
import index from './gameIndex.json';
import sockets from './socketItems.json';
import passives from './passiveStatSources.json';
import { passiveSourceKey } from './passiveWikiEntries.mjs';
import { wikiSupportEntries } from './reviewedSupports.mjs';
import { wikiStatus } from './wikiStatus.js';
import { formatUniqueMod, hasDisplayableUniqueMod, uniqueItemTitle } from './formatUniqueMod.mjs';

import {
  buildStackLimitSources,
  isStackLimitStat,
  splitStackLimitGem,
} from './stackLimitSources.mjs';

export const stackLimitTable = (mechanic) =>
  buildStackLimitSources(
    mechanic,
    gear,
    index,
    passives,
    (stat, [name, region, mode, tags, value]) =>
      passiveSourceKey(name, region, stat, mode, tags, value),
  );

const types = [
  [
    'Physical',
    'Физический',
    'Bleed(?:ing)?',
    'Rend lets physical hits apply Bleeding. Its slams and critical hits can deal part of the remaining bleed immediately.|С Rend физическое попадание может вызвать кровотечение. Удар Slam или критическое попадание с этим саппортом наносит часть будущего урона кровотечения сразу.',
  ],
  [
    'Fire',
    'Огонь',
    'Ignit(?:e|es|ed|ing)',
    'Ignite deals damage over time. Check the skill: Pyre of Faith deals sustained fire damage around you but explicitly cannot Ignite.|Поджог наносит урон со временем. Важно, каким умением вы бьёте: Pyre of Faith постоянно обжигает врагов вокруг героя, но само умение не накладывает поджог.',
  ],
  [
    'Cold',
    'Холод',
    'Chill(?:ed)?|Freez(?:e|es|ing)|Frozen|Brittle',
    'Frost Nova chills nearby enemies. Filling a boss freeze bar opens a Brittle window that Frostbreak can exploit.|Frost Nova охлаждает ближайших врагов. Когда шкала заморозки босса заполнится, наступает окно Brittle: с Frostbreak попадания в это время наносят больше урона.',
  ],
  [
    'Lightning',
    'Молния',
    'Shock(?:ed|ing)?',
    'Added Lightning adds lightning damage and a chance to Shock. Chain Lightning can jump between enemies; its jumps are a property of that skill.|Added Lightning добавляет урон молнией и шанс наложить шок. Chain Lightning перескакивает между врагами благодаря свойству самого умения.',
  ],
  [
    'Poison',
    'Яд',
    'Poisons?|Poisoned',
    'Herald of Rot adds poison damage to hits. Deep Wounds improves damage over time from Poison while leaving hit damage unchanged.|Herald of Rot добавляет урон ядом к попаданиям. Deep Wounds усиливает периодический урон от отравления, а величина самого попадания остаётся прежней.',
  ],
  [
    'Chaos',
    'Хаос',
    'Entropy|Entropic',
    'The Chaos support turns part of a hit into Entropy, which bypasses armour and elemental resistance. Entropic Focus increases the damage of its implosion.|Саппорт Chaos превращает часть попадания в Entropy: этот урон обходит броню и сопротивления стихиям. Entropic Focus усиливает урон схлопывания Entropy.',
  ],
];
const elemental = new Set(['Fire', 'Cold', 'Lightning']);
export function combatSourceTables(term, type = null, stackMechanic = null) {
  const tables = [];
  const stackLimits = stackLimitTable(stackMechanic);
  if (stackLimits) tables.push(stackLimits);
  function table(title, headers, rows, group) {
    if (rows.length)
      tables.push({
        title,
        headers,
        rows: rows.map((r) => r.cells),
        targets: new Map(rows.map((r) => [r.cells, r.id])),
        group,
      });
  }
  const modifier = ['Item|Предмет', 'Related modifier|Связанное свойство'];
  const bases = new Map(gear.bases.map((b) => [b.id, b]));
  function equipment(items, unique) {
    return items.flatMap((item) => {
      const lines = [
        ...(unique ? bases.get(item.base)?.implicit || [] : item.implicit || []),
        ...(unique
          ? item.lines
              .filter(
                (line) =>
                  !isStackLimitStat(stackMechanic, line.key?.[0]) && hasDisplayableUniqueMod(line),
              )
              .map(formatUniqueMod)
          : []),
      ].filter((line) => term.test(line));
      return lines.length
        ? [
            {
              id: (unique ? 'unique-' : '') + item.id,
              cells: [unique ? uniqueItemTitle(item) : item.name, [...new Set(lines)].join(' · ')],
            },
          ]
        : [];
    });
  }
  table('Item bases|Базы предметов', modifier, equipment(gear.bases, false), 'bases');
  table('Unique items|Уникальные предметы', modifier, equipment(gear.uniques, true), 'uniqueItems');
  table(
    'Runes and jewels|Руны и самоцветы',
    modifier,
    sockets.flatMap((item) => {
      const effects = item.rows.filter(
        ([slot, text]) => /^(Weapon|Armour)\|/.test(slot) && term.test(text),
      );
      return effects.length
        ? [
            {
              id: item.id,
              cells: [
                item.title,
                effects.map(([slot, text]) => slot.split('|')[0] + ' · ' + text).join(' · '),
              ],
            },
          ]
        : [];
    }),
    'materials',
  );
  for (const [group, entries, title] of [
    ['active', index.gems, 'Skill gems|Камни умений'],
    [
      'support',
      wikiSupportEntries(index.supports, wikiStatus.localGemCatalogBuild),
      'Support gems|Камни поддержки',
    ],
  ]) {
    table(
      title,
      ['Gem|Камень', 'Game description|Описание в игре'],
      entries
        .map((g) => ({ ...g, desc: splitStackLimitGem(stackMechanic, g).other }))
        .filter(
          (g) =>
            g.tags.some((t) => term.test(t)) ||
            term.test(g.desc) ||
            (type && type !== 'Physical' && g.stats.DamageType === type) ||
            (type === 'Physical' && g.stats.DamageType === type && g.stats.Effectiveness > 0),
        )
        .map((g) => ({ id: g.id, cells: [g.name, g.desc] })),
      group,
    );
  }
  const nodes = Object.entries(passives)
    .filter(([stat]) => !isStackLimitStat(stackMechanic, stat))
    .flatMap(([stat, rows]) =>
      rows
        .filter(
          ([, , , tags]) =>
            term.test(tags.join(' ')) ||
            term.test(stat.replace(/([a-z])([A-Z])/g, '$1 $2').replaceAll('_', ' ')),
        )
        .map(([name, region, mode, tags, value]) => ({
          id: passiveSourceKey(name, region, stat, mode, tags, value),
          cells: [name, region, [stat, mode, ...tags].join(' · '), String(value)],
        })),
    );
  table(
    'Passive tree|Пассивки дерева',
    ['Passive|Пассивка', 'Region|Ветка', 'Modifier|Свойство', 'Per node|За узел'],
    nodes,
    'passives',
  );
  return tables;
}
const physicalPenetration115 =
  'In the Patch 115 tables, Brutal Edge, Heavy Blows, Marrowcrack, Steady Iron and Weight of the Mountain each grant 10% Physical Damage Reduction penetration. Maim grants 20%; its separate debuff raises Physical hit damage taken, not Bleed damage. Penetration is not a flat damage multiplier.|По таблицам патча 115 Brutal Edge, Heavy Blows, Marrowcrack, Steady Iron и Weight of the Mountain дают по 10% пробития снижения физического урона. Maim даёт 20%; отдельный дебафф Maim усиливает получаемый физический урон от попаданий, а не кровотечение. Пробитие не равно прямому множителю урона.|补丁 115 数据表中，Brutal Edge、Heavy Blows、Marrowcrack、Steady Iron 和 Weight of the Mountain 各提供 10% 物理伤害减免穿透。Maim 提供 20%；它的另一项减益增加受到的物理命中伤害，不增加流血伤害。穿透不是固定伤害乘数。|패치 115 표에서 Brutal Edge, Heavy Blows, Marrowcrack, Steady Iron, Weight of the Mountain은 각각 물리 피해 감소 관통 10%를 줍니다. Maim은 20%를 주며, 별도 약화 효과는 받는 물리 타격 피해만 늘리고 출혈 피해는 늘리지 않습니다. 관통은 고정 피해 배율이 아닙니다.';

export const damageTypes = types.map(([type, ru, status, description]) => {
  // The game also uses "fire" as a verb for shooting and triggering skills.
  const typeTerm = type === 'Fire' ? 'Fire(?!\\s+(?:\\d|a\\s+volley|at\\s+most))' : type;
  const term = new RegExp(
    '\\b(?:' + [typeTerm, status, ...(elemental.has(type) ? ['Elemental'] : [])].join('|') + ')\\b',
    'i',
  );
  return {
    id: 'damage-' + type.toLowerCase(),
    category: 'damageTypes',
    group: 'combatStats',
    title: type + ' damage|Урон: ' + ru,
    recipe: type + ' damage',
    keys: type + ' ' + ru + ' ' + status,
    imageSrc: './currency/oathshard.png',
    headings: [
      'Mechanics and status effects|Механика и состояния',
      ...(type === 'Physical' ? ['Penetration|Пробитие|穿透|관통'] : []),
    ],
    paragraphs: [description, ...(type === 'Physical' ? [physicalPenetration115] : [])],
    damageTables: combatSourceTables(term, type),
  };
});
export const damageOverview = {
  id: 'damage-types-overview',
  category: 'damageTypes',
  group: 'combatStats',
  title: 'Damage types|Типы урона|伤害类型|피해 유형',
  recipe: 'Damage types',
  keys: 'damage type overview типы урона виды урона',
  imageSrc: './currency/oathshard.png',
  headings: [
    'Elemental damage|Стихийный урон|元素伤害|원소 피해',
    'Physical, poison and chaos|Физический урон, яд и хаос|物理、毒素与混沌|물리, 독, 카오스',
  ],
  paragraphs: [
    'Fire, cold and lightning are elemental damage types. Ignite deals damage over time. Cold skills can Chill or Freeze, and lightning skills can Shock. Check each skill for the effects it can apply.|Огонь, холод и молния относятся к стихиям. Поджог наносит периодический урон. Умения холода могут охлаждать или замораживать, а умения молнии — накладывать шок. Конкретный эффект зависит от умения.|火焰、冰冷和闪电属于元素伤害。点燃造成持续伤害。冰冷技能可以冰缓或冻结，闪电技能可以造成感电。具体效果取决于技能。|화염, 냉기, 번개는 원소 피해입니다. 점화는 지속 피해를 줍니다. 냉기 스킬은 냉각이나 동결을, 번개 스킬은 감전을 유발할 수 있습니다. 적용 가능한 효과는 스킬마다 다릅니다.',
    'Rend lets physical hits apply Bleeding. Poison can deal damage over time. The Chaos support converts part of a hit into Entropy, which bypasses armour and elemental resistance.|С поддержкой Rend физические попадания могут вызвать кровотечение. Яд может наносить периодический урон. Камень поддержки Chaos превращает часть урона попадания в Entropy, которая обходит броню и сопротивления стихиям.|Rend 使物理击中可以造成流血。毒素可以造成持续伤害。Chaos 辅助将部分击中伤害转化为 Entropy，绕过护甲和元素抗性。|Rend 보조를 사용하면 물리 명중으로 출혈을 유발할 수 있습니다. 독은 지속 피해를 줄 수 있습니다. Chaos 보조는 명중 피해 일부를 방어도와 원소 저항을 무시하는 Entropy로 전환합니다.',
  ],
  related: damageTypes.map((page) => page.id),
};
