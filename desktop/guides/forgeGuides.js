import forge from './forgeReference.json';
import { coinIcon } from '../marketArt.js';

const descriptions = {
  ember:
    'Уголь для крафтов I ступени. Например, им можно перекрутить значение выбранного мода внутри его тира.',
  rune: 'Glyph Shard оплачивает крафты II ступени. В кузнице можно снять выбранный мод и освободить его место.',
  oathsteel:
    'Материал крафтов III ступени. Используется также для качества и сборки уника из шести Red Shards.',
  whetstone:
    'Повышает качество оружия до 20%. За одно применение белое оружие получает +5%, магическое +2%, редкое или уникальное +1%.',
  rivet:
    'Повышает качество брони до 20%. За одно применение белая броня получает +5%, магическая +2%, редкая или уникальная +1%.',
  heartwood:
    'Древесина из Myrh Forest. Служит дополнительным материалом в лесных рецептах кузницы.',
  sunstone: 'Камень из Desolated Plains. Расходуется в рецептах кузницы этой области.',
  frost_iron: 'Материал Harmoniyan Lands. Например, нужен для Rimebite — добавления урона холодом.',
  deepstone: 'Massadian Essence расходуется в рецептах кузницы из Massadian Fire Lands.',
  bog_amber: 'Янтарь Kabarian Swamp. Расходуется в болотных рецептах кузницы.',
  gloomsilver:
    'В кузнице оплачивает Lightless Anneal, Red Forge и другие улучшения. В кубе нужен для переноса мода между идолами через Idol Binding.',
  oathcinder:
    'Расходуется на Unswear. Есть шанс 5% уничтожить предмет. После успешного крафта кузница и куб больше не смогут его изменить.',
  forgeheart:
    'Увеличивает Forge Potential магического или редкого предмета на четверть. Также служит ингредиентом Red Forge.',
  oathshard:
    'Три Oathmark Shard добавляют магическому или редкому предмету одно гнездо сверх обычного лимита.',
  rivenstone:
    'Rivenstone повышает подходящий выпавший мод T1 до T0 (Riven). Стоимость зависит от строки. Расход Forge Potential — 0.',
  core_ember:
    'Материал Core Rupture для крафтов IV ступени в Skyforge. Также нужен для добавления строки редкому идолу через Idol Filling.',
};
const extra = [
  [
    'gold',
    'Gold',
    'Pays for market listings priced in gold and the gold fee for Idol Binding.|Оплачивает покупки за золото и сбор за перенос строки между идолами через Idol Binding.',
  ],
  [
    'cog',
    'Clockwork Cog',
    'Used to raise item quality up to 30%. Found in the Gnome Realms.|Повышает качество предмета до 30%. Встречается в Gnome Realms.',
  ],
  [
    'scar',
    'Scar',
    'Use one Scar to scar an item. This locks its modifiers. The deepest Wound-Born drops a Scar.|Один Scar накладывает шрам и блокирует обычное изменение модов. Выпадает с Wound-Born на последней глубине.',
  ],
  [
    'suture',
    'Suture',
    'Use three Sutures to reroll the Scarred modifier on an already scarred item. Wound-Born drop Sutures from Depth 2.|Три Suture перекручивают Scarred-мод на предмете со шрамом. Выпадают с Wound-Born начиная с глубины 2.',
  ],
];
const materials = [
  ...forge.materials.map((m) => [
    m.id,
    m.name,
    descriptions[m.id] ? m.text + '|' + descriptions[m.id] : m.text,
  ]),
  ...extra,
];
const materialNames = new Map(materials.map(([id, name]) => [id, name]));
const specific = {
  forge_rivenstone:
    'Повысь выбранный мод T1 до T0. Открой Forge → Mastery → Rivenstone, положи предмет и выбери строку T1 с доступным Riven-тиром.',
  forge_heart:
    'Положи магический или редкий предмет в Forge и выбери Forgeheart. Его Forge Potential навсегда вырастет на четверть.',
};
const quench114 =
  'Rerolls the tier and value of ordinary non-crafted modifiers. Crafted modifiers stay; in Patch 114, Riven-tier lines keep their grown values.|Заменяет тир и значение обычных некрафтовых модов. Крафтовые моды остаются, а с патча 114 строки Riven Tier сохраняют выросшие значения.|重掷普通非工艺词缀的阶级和数值。工艺词缀不变；补丁 114 中，裂隙阶词缀保留成长后的数值。|일반 비제작 옵션의 등급과 수치를 다시 굴립니다. 제작 옵션은 유지되며, 패치 114에서는 리븐 등급 옵션이 성장한 수치를 유지합니다.';
export const forgeGuides = forge.recipes.map((r) => ({
  ...r,
  forgeGroup: r.group,
  category: 'forge',
  group: 'operations',
  recipe: r.name,
  title: r.name,
  imageSrc: coinIcon(r.costs[0][0]),
  outcome:
    r.id === 'forge_quench' ? quench114 : r.text + (specific[r.id] ? '|' + specific[r.id] : ''),
  ingredients: r.costs.map(([id, n]) => n + ' ' + materialNames.get(id)).join(' + '),
  keys: [
    r.unlock,
    r.group,
    r.secret ? 'secret секретный' : '',
    r.id === 'forge_rivenstone' ? 'T1 T0 тир ривенстоун' : '',
  ].join(' '),
}));
export const currencyGuides = materials.map(([id, name, text]) => ({
  category: 'currency',
  group: 'uses',
  recipe: name,
  title: name,
  id,
  imageSrc: coinIcon(id),
  outcome: text,
  related: forgeGuides.filter((g) => g.costs.some(([mat]) => mat === id)),
  ingredients: id,
  keys: text,
}));
