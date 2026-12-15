import {
  buildDropRoutes,
  isPinnacleChaseRate,
  pinnacleChaseChanceUnknown,
} from './dropCardRoutes.mjs';
import { itemTypes } from './itemTypes.js';
import { applyWikiDiscovery } from './wikiDiscovery.mjs';
import { ailmentPages, dotDetails } from './ailments.js';
import { combatSourceTables, damageOverview, damageTypes } from './damageTypes.js';
import { formatUniqueMod, hasDisplayableUniqueMod, uniqueItemTitle } from './formatUniqueMod.mjs';
import { itemIcon } from '../marketArt';
import { guardianRoll } from './guardianRoll.mjs';
import { wikiStatus } from './wikiStatus.js';
import { passiveWikiEntries } from './passiveWikiEntries.mjs';
import bundledNodes from './passiveWikiNodes.json';
import bundledPassiveVersion from './passiveStatSourcesVersion.json';
const estimate = wikiStatus.verified
  ? { en: '', ru: '' }
  : { en: 'Unverified estimate: ', ru: 'Непроверенная оценка: ' };
import {
  coreEstimateCaveat,
  coreExampleSummary,
  coreRoll,
  STANDARD_CORE_LAND,
} from './coreRoll.mjs';
import { uniqueSourceLines } from './uniqueSourceLines.mjs';
import bossRewards from './bossRewardsData.mjs';
import dropCatalog from './dropCatalog.json';
import { namedDropExamples } from './namedDropExamples.mjs';
import bossLocations from './bossLocations.json';
import { PINNACLE_ID, pinnacleGuide, updatePinnacleLessons } from './pinnacleGuide.mjs';
import {
  GATE_BOSSES_ID,
  RIVEN_LORDS_ID,
  gateBossGuide,
  pinnacleLootTable,
  rivenLordLootTable,
} from './bossGuides.mjs';
import sockets from './socketItems.json';
import cubeItems from './cubeItems.json';
import uniqueDrops from '../uniqueDrops.json';
import codex from './codex.json';
import { combatEntries } from './combatEntries';
import { gameEntries, supportById } from './gameIndex';
import mapActivities from './mapActivities.json';
import wikiRecords from './wikiRecords.json';
import { characterStats } from './characterStats.js';
import { patchTermGuides } from './patchTermGuides.mjs';
import { patchNoteFor, patchNotes } from './patchNotes.mjs';
import { rareGoldGuide } from './rareGoldGuide.mjs';
import { summitGuide } from './summitGuide.mjs';
import { lootGuides } from './lootGuides.js';
import { cubeLabs, cubeRecords } from './cubeRecords.js';
export { cubeLabs, cubeRecords };
import { forgeGuides, currencyGuides } from './forgeGuides.js';
import { gearOps, cubeOps } from './craftSession.mjs';
export const forgeLabIds = [
  'forge_rivenstone',
  'forge_quality81_whet',
  'forge_quality81_rivet',
  'forge_socket',
];
export const forgeLabs = forgeGuides.filter((g) => gearOps.has(g.kind));
export const codexRedirects = new Map([
  ['codex-c30_Steps_22_Text', 'codex-dot'],
  ['codex-c30_Steps_19_Text', 'codex-increased-more'],
  ['codex-c30_Steps_21_Text', PINNACLE_ID],
]);
const nodeSnapshot = wikiStatus.publicPassiveNodes;
export const database = [
  ...patchNotes,
  ...patchTermGuides,
  ...passiveWikiEntries(nodeSnapshot?.nodes || bundledNodes, nodeSnapshot || bundledPassiveVersion),
  ...codex
    .filter((e) => e.id !== 'patch' && !codexRedirects.has(e.id))
    .map((e) => ({
      ...e,
      related:
        e.related ||
        [supportById.get(/^codex-c30_supports_(.+)_Description$/.exec(e.id)?.[1])?.id].filter(
          Boolean,
        ),
      ...(e.id === 'codex-dot'
        ? { ...dotDetails, aliases: [...e.aliases, 'Урон со временем'] }
        : {}),
      ...(e.id === 'codex-c30_Steps_23_Text'
        ? {
            headings: [
              e.notes[0][0],
              'Example hit|Пример попадания',
              'Cast on Crit|Срабатывание Cast on Crit',
            ],
            paragraphs: [
              e.notes[0][1],
              'With the base critical multiplier, a hit that normally deals 100 damage deals 175 on a critical strike. Raising critical chance makes those 175-damage hits more frequent. Raising the multiplier makes each critical hit stronger.|При базовом множителе попадание на 100 урона наносит 175 при крите. Шанс крита определяет, как часто выпадает такое попадание. Множитель определяет его урон.',
              'Cast on Crit can trigger a linked spell when the supported skill crits. The triggered spell must be on your skill bar and costs its full mana. See the support gem for cooldowns and totem rules.|Когда поддерживаемое умение критует, Cast on Crit может активировать связанное заклинание. Оно должно быть на панели умений и расходует полную стоимость маны. В карточке камня указаны перезарядки и условия для тотемов.',
            ],
            aliases: [...(e.aliases || []), 'Critical Strike', 'Crit', 'Crits', 'крит', 'криты'],
            related: ['cast_on_crit'],
            damageTables: combatSourceTables(/\bcrit(?:ical|ically|s)?\b/i),
          }
        : {}),
      ...(e.id === 'codex-c30_faq_golems'
        ? {
            related: [...(e.related || []), 'summon_venom_golem'],
            notes: e.notes.flatMap(([label, text]) => {
              // Correct the imported legacy wording in the Wiki view, not the source file.
              const summary = text
                .replace(
                  ' Venom: enemies take 7.5% more damage; your hits inside gain 20% Poison chance.',
                  '',
                )
                .replace(
                  ' Отрава: враги получают на 7,5% больше урона; ваши удары внутри получают 20% шанса Яда.',
                  '',
                );
              if (summary === text) return [[label, text]];
              return [
                [
                  'Venom Golem · skill description in build 114|Venom Golem · описание умения в билде 114|毒魔像 · 114 版本技能说明|맹독 골렘 · 빌드 114 스킬 설명',
                  'Enemies near the golem take up to 2% more damage. Hits against them gain up to +20% Poison chance.|Враги рядом с големом получают до 2% больше урона. Попадания по ним получают до +20% к шансу наложить яд.|魔像附近的敌人承受的伤害最多总增 2%。对其命中时，中毒几率最多提高 20 个百分点。|골렘 주변 적은 받는 피해가 최대 2% 증폭됩니다. 이 적을 적중시키면 중독 확률이 최대 20%p 증가합니다.',
                ],
                [
                  'In-game guide summary|Кратко из игрового справочника|游戏指南摘要|게임 가이드 요약',
                  summary,
                ],
              ];
            }),
          }
        : {}),
      ...(e.id === 'codex-increased-more'
        ? {
            notes: [
              ...e.notes,
              [
                'Modifier wording|Формулировка модификатора|词缀说明|속성 설명',
                'If a more modifier explicitly adds with similar bonuses, combine those bonuses before applying the multiplier.|Если в модификаторе more указано, что он складывается с аналогичными бонусами, сложите их перед применением множителя.|如果总增词缀注明与同类加成相加，请先将这些加成相加，再应用倍率。|같은 종류의 보너스와 합산한다고 명시된 more 속성은 해당 보너스를 먼저 더한 뒤 배율을 적용합니다.',
              ],
            ],
          }
        : {}),
      ...(e.id === 'codex-c30_Steps_6_Text'
        ? {
            ...characterStats.find((page) => page.id === 'stat-Resist'),
            id: e.id,
            title: 'Resistances|Сопротивления',
            aliases: e.aliases,
          }
        : {}),
      category: 'codex',
      group: 'glossary',
      recipe: e.title.split('|')[0],
      keys: (e.aliases || []).join(' '),
      ...(e.id === PINNACLE_ID
        ? {
            ...pinnacleGuide(bossLocations, { installedBuild: wikiStatus.localBossLocationsBuild }),
            category: 'bosses',
            group: 'pinnacleBosses',
          }
        : {}),
      ...(e.id === RIVEN_LORDS_ID
        ? { category: 'bosses', group: 'rivenLords', aliases: ['Riven Lords', 'Владыки Ривен'] }
        : {}),
      ...(e.id === 'game-rift-lessons'
        ? { notes: updatePinnacleLessons(e.notes, bossLocations) }
        : {}),
    })),
  {
    id: 'forge-t0-riven',
    category: 'codex',
    group: 'glossary',
    recipe: 'T0 at the Forge',
    title: 'T0 at the Forge: Riven affixes and gem levels|T0 в кузнице: Riven-моды и уровни гемов',
    imageSrc: currencyGuides.find((m) => m.id === 'rivenstone').imageSrc,
    keys: 'upgrade tier mastery rivenstone skill level gems drop т0 т1 гемы ривенстоун дроп кузница',
    headings: [
      'At the Forge|В кузнице',
      'Several T0 lines on one item|Несколько T0 на одном предмете',
      'Why the Forge refuses a line|Почему кузница отказывает',
      'On dropped gear|На выпавшей экипировке',
      'Game data|Источники в данных игры',
    ],
    paragraphs: [
      'Upgrade tier stops at T1. For a line with a Riven variant, open Forge → Mastery → Rivenstone and select the T1 line. The Forge shows the Rivenstone cost for the selected line.|Обычный рецепт Upgrade tier заканчивается на T1. Если у строки есть Riven-вариант, откройте Forge → Mastery → Rivenstone и выберите строку T1. Кузница показывает стоимость в Rivenstone для выбранной строки.',
      'Start with dropped affixes that have Riven variants. Bring an eligible line to T1, select it for Rivenstone, then repeat for each other eligible line. Existing T0 lines can coexist. For example, the Oath Call staff on the market had five Riven affixes and one ordinary gem-level prefix. A listing shows the result, not its crafting history.|Начните с базы с выпавшими аффиксами, у которых есть Riven-варианты. Доведите подходящую строку до T1, выберите её для Rivenstone и повторите для остальных подходящих строк. На посохе Oath Call с рынка одновременно было пять Riven-модов и один обычный префикс уровня гемов. История крафта в лоте не указана.',
      'Rivenstone requires a naturally occurring T1 line. Crafted, Oathsworn and Scarred lines are ineligible. Check the selected line itself. A crafted suffix elsewhere does not make the gem prefix crafted. Upgrade tier stops at T1 even for eligible affixes. Gem levels can cost more Rivenstones than ordinary lines.|Для Rivenstone нужна выпавшая строка T1 с Riven-вариантом. Строки с метками Crafted, Oathsworn или Scarred не подходят. Проверяйте метку у самого префикса: крафтовый суффикс в другом месте предмета не делает префикс гемов крафтовым. Обычный Upgrade tier останавливается на T1 даже у подходящего мода. Повышение уровней гемов может стоить несколько Rivenstone.',
      'Eligible T1 lines can also become T0 on item level 84+ gear dropped at Rupture Level 120 or higher. Check the exact affix family. A Riven version of one modifier does not imply that every modifier on that item has one.|На экипировке уровня предмета 84+, выпавшей при Rupture Level 120 и выше, подходящая строка T1 также может стать T0. Доступность определяется конкретным модификатором. Например, у силы эффекта проклятий и уровня всех гемов есть собственные Riven-варианты.',
      'Gameplay/forge.json (forge_rivenstone) defines the recipe. T1 values come from Items/affixes.json. T0 values below are actual rolls observed on market items, including +4 on the Dusk Song staff.|Рецепт задан в Gameplay/forge.json (forge_rivenstone). Значения T1 взяты из Items/affixes.json. Для T0 указаны реальные значения на предметах с рынка, включая +4 на посохе Dusk Song.',
    ],
    headers: ['Level of all Skill Gems|Уровень всех гемов', 'T1', 'T0 (Riven)'],
    rows: [
      ['Standard prefix|Обычный префикс', '+2', '+3'],
      ['Bow prefix|Префикс лука', '+2', '+3'],
      ['Staff prefix|Префикс посоха', '+3', '+4'],
    ],
  },
  ...currencyGuides,
  ...forgeGuides,
  ...cubeRecords,
  ...itemTypes,
  ...characterStats,
  ...ailmentPages,
  damageOverview,
  ...damageTypes.map((page) => ({
    ...page,
    related: ailmentPages
      .filter((ailment) => ailment.related.includes(page.id))
      .map((ailment) => ailment.id),
  })),
  rareGoldGuide,
  ...lootGuides,
  gateBossGuide(combatEntries),
  ...wikiRecords,
  summitGuide,
  ...mapActivities,
  ...[
    ...sockets,
    ...cubeItems.uniques
      .filter((u) => u.base === 'dwarven_rune')
      .map((u) => ({
        id: u.id,
        title: u.name,
        group: 'dwarfRunes',
        imageSrc: './market-art/p_u_' + u.id + '.webp',
        rows: [
          ['Level|Уровень', String(u.level)],
          ...u.lines.map((m) => [
            m.label,
            [m.lo, m.hi].filter((v, i, a) => i === 0 || v !== a[0]).join('–'),
          ]),
        ],
      })),
  ].map((s) => ({
    ...s,
    category: 'materials',
    recipe: s.title,
    paragraphs: [],
    headers: ['Property|Свойство', 'Value|Значение'],
    keys: s.id,
  })),
  ...gameEntries,
  ...combatEntries,
];
const norm = (text) => text.trim().toLowerCase().replace(/^the /, '');
// Pinnacle fights reuse these Guardians' kits (Rifts/pinnacle91.json).
const encounterTitles = {
  'riven lord': 'Your Oath: the Riven Lords',
  'riven guardian': 'Riven maps: modifiers',
  'any pinnacle boss': 'The Pinnacle',
  'void archon, eater of oaths': 'The Void Archon',
  'ash tyrant of massad': 'The Demon Warlord',
  'ash tyrant': 'The Demon Warlord',
  'blood regent of kabar': 'The Vampire Lord',
  'blood regent': 'The Vampire Lord',
  'jarl hrafn, the last oathkeeper': 'Jarl Hrafn',
  'last jarl': 'Jarl Hrafn',
  'core guardian': 'The Core',
  'core lord': 'The Core',
  'clean wound closure': 'The Wound',
};
const sourceNotes = {
  'Sigil of the Unmade':
    'The Guardian guarantees a chaos red and can drop Heart of Entropy. Dying breaks the promise.|Страж гарантированно роняет красный предмет хаоса и может дать Heart of Entropy. При смерти обещанная награда теряется.',
  'Sigil of the Forge Below':
    'A Deep Forge opens beneath the Guardian arena. The hoard rolls a Deep-Forged red at four times the Core odds.|Под ареной стража открывается глубинная кузница. Шанс получить Deep-Forged предмет из сокровищницы вчетверо выше, чем в Ядре.',
  'The Oathfield':
    'A Rupture biome of open golden fields, graves and ruined arches.|Биом Разлома с золотыми полями, могилами и разрушенными арками.',
  'The Sand Matriarch':
    'The Guardian associated with the Lost City of the Desolated Plains.|Страж, связанный с Затерянным городом в Desolated Plains.',
};
const entries = [...database];
const pools = new Map();
export const dropSourcePages = new Map();
export const dropPools = new Map();
const dropVariants = new Map();
const itemsById = new Map(cubeItems.uniques.map((u) => [u.id, u]));
for (const [id, drop] of Object.entries(uniqueDrops)) {
  const sources = [...drop.sources];
  if (drop.favoured?.zone)
    sources.push(drop.favoured.zone + ' · ×' + drop.favoured.weightMultiplier);
  for (const source of sources) {
    const name = source.split(' · ')[0];
    if (!pools.has(name)) pools.set(name, []);
    const title = itemsById.get(id)?.name || id;
    const variantKey = JSON.stringify([title, source]);
    if (!dropVariants.has(variantKey)) {
      dropVariants.set(variantKey, new Set());
      pools.get(name).push([title, source]);
    }
    dropVariants.get(variantKey).add(id);
  }
}
for (const [name, rows] of pools) {
  const key = norm(name);
  const variants = Object.fromEntries(
    rows.map((row) => [JSON.stringify(row), [...dropVariants.get(JSON.stringify(row))]]),
  );
  const title = norm(encounterTitles[key] || name);
  const candidates = entries.filter((entry) =>
    entry.title.split('|').some((label) => norm(label) === title),
  );
  let encounter = candidates.find((entry) => entry.category === 'mechanics') || candidates[0];
  if (!encounter && sourceNotes[name]) {
    encounter = {
      id: 'encounter-' + key,
      category: 'loot',
      group: 'sources',
      title: name,
      recipe: name,
      paragraphs: [sourceNotes[name]],
      headings: ['Encounter|Встреча'],
      headers: ['Item|Предмет', 'Source|Источник'],
      rows,
      imageSrc: './mechanics/' + (name.startsWith('Sigil') ? 'core' : 'world') + '.webp',
    };
    database.push(encounter);
  }
  if (!encounter) {
    const guardians = combatEntries
      .filter((g) => g.encounter?.guardian?.includes(name))
      .map((g) => g.name);
    encounter = {
      id: 'zone-' + key,
      category: 'loot',
      group: 'sources',
      title: name,
      recipe: name,
      imageSrc: './mechanics/world.webp',
      headings: [
        'Favoured drops|Предпочтительная добыча',
        ...(guardians.length ? ['Possible Guardians|Возможные стражи'] : []),
      ],
      paragraphs: [
        'In this biome the listed items receive a higher drop weight. The multiplier applies to their weight in the drop pool.|В этом биоме у перечисленных предметов повышен вес выпадения. Множитель применяется к весу предмета в пуле добычи.',
        ...(guardians.length ? [guardians.join(', ')] : []),
      ],
      headers: ['Item|Предмет', 'Drop weight|Вес выпадения'],
      rows,
    };
    database.push(encounter);
  }
  const pool = {
    id: 'drop-source-' + name.toLowerCase(),
    category: 'loot',
    group: 'sources',
    title: name,
    recipe: name,
    paragraphs: [],
    headers: ['Item|Предмет', 'Source|Источник'],
    rows,
    imageSrc: encounter.imageSrc || './mechanics/boss.webp',
    variants,
    encounterGuide: encounter.id,
  };
  if (encounter.rows === rows && rows.some((row) => row[1].includes(' · ×'))) {
    encounter.headers = [
      'Item|Предмет',
      'Drop source|Источник',
      'Weight in this biome|Вес в этом биоме',
    ];
    encounter.rows = rows.map((row) => {
      const ids = variants[JSON.stringify(row)];
      const weights = ids
        .map((id) => uniqueDrops[id])
        .filter((d) => d.favoured?.zone === name)
        .map(
          (d) =>
            d.weight +
            ' × ' +
            d.favoured.weightMultiplier +
            ' = ' +
            d.weight * d.favoured.weightMultiplier,
        );
      const cells = [...row, [...new Set(weights)].join(' / ') || '—'];
      variants[JSON.stringify(cells)] = ids;
      return cells;
    });
    encounter.variants = variants;
    const guardians = Object.entries(bossLocations)
      .filter(([, entry]) => entry.zones?.includes(name))
      .map(([boss]) => boss);
    if (guardians.length && !encounter.headings.includes('Possible Guardians|Возможные стражи')) {
      encounter.headings.push('Possible Guardians|Возможные стражи');
      encounter.paragraphs.push(guardians.join(', '));
    }
  }
  if (encounter.rows === rows) encounter.variants = variants;
  database.push(pool);
  dropPools.set(name, pool);
  dropSourcePages.set(name, encounter);
}
const guardianRates = new Map();
const pinnacleChaseSourcesByItem = new Map();
for (const item of dropCatalog) {
  for (const rate of item.rates) {
    if (isPinnacleChaseRate(rate)) {
      if (!pinnacleChaseSourcesByItem.has(item.id))
        pinnacleChaseSourcesByItem.set(item.id, new Set());
      pinnacleChaseSourcesByItem.get(item.id).add(rate.source);
    }
    if (rate.file !== 'Rifts/bosses.json') continue;
    if (!guardianRates.has(rate.source)) guardianRates.set(rate.source, new Map());
    guardianRates.get(rate.source).set(item.id, rate.chance);
  }
}
for (const [name, location] of Object.entries(bossLocations)) {
  const page = dropPools.get(name);
  if (!page) continue;
  const { alias, land, fragment, need, unlock, fragmentLevel } = location;
  const sources = alias ? [name, alias, 'Any Pinnacle boss'] : [name];
  page.relatedGuide = page.encounterGuide;
  delete page.encounterGuide;
  page.rows = [];
  page.variants = {};
  // Shipping executable SigWeight95 (RVA 0x6281f30): repeat eligible IDs by
  // clamped weight, then pick a random index (0x639adc0).
  const sigWeights = new Map(
    (location.signature || []).map((id) => {
      const w = uniqueDrops[id]?.weight;
      return [id, w > 0 ? Math.min(w, 200) : 100];
    }),
  );
  const total = [...sigWeights.values()].reduce((sum, w) => sum + w, 0);
  for (const source of sources) {
    for (const row of pools.get(source) || []) {
      const ids = [...dropVariants.get(JSON.stringify(row))];
      const details = row[1].split(' · ').slice(1);
      const odds = details.find((v) => v.startsWith('1/'));
      const chase = guardianRates.get(name)?.get(ids[0]);
      let chance = chase ? chase * 100 + '%' : '—';
      if (odds) {
        const denominator = Number(odds.slice(2).replaceAll(',', ''));
        const sourceId =
          source === 'Any Pinnacle boss' ? 'Pinnacle' : alias?.toLowerCase().replaceAll(' ', '_');
        const affected = ids.some((id) => pinnacleChaseSourcesByItem.get(id)?.has(sourceId));
        chance = affected
          ? pinnacleChaseChanceUnknown
          : odds + ' (' + Number((100 / denominator).toPrecision(3)) + '%)';
      } else if (ids.includes(location.own)) {
        chance =
          location.chance * 100 +
          '% · RL ' +
          location.uberLevel +
          '+: ' +
          location.uber * 100 +
          '%';
      }
      const pinnacle = bossRewards.bosses[name];
      if (
        !odds &&
        pinnacle &&
        !ids.includes(location.own) &&
        pinnacle.alternates.includes(row[0])
      ) {
        const n = pinnacle.alternates.length;
        const percent = (chance) => Number(((100 * (1 - chance)) / n).toFixed(4)) + '%';
        chance =
          percent(location.chance) + ' · RL ' + location.uberLevel + '+: ' + percent(location.uber);
      }
      const weights = [...new Set(ids.map((id) => uniqueDrops[id].weight))];
      const cells = [
        row[0],
        details.filter((v) => v !== odds).join(' · ') || '—',
        weights.join(' / '),
        chance,
      ];
      if (total) {
        const w = sigWeights.get(ids[0]);
        cells.push(w ? ((100 * w) / total).toFixed(2) + '%' : '—');
      }
      page.rows.push(cells);
      page.variants[JSON.stringify(cells)] = ids;
    }
  }
  page.headers = [
    'Item|Предмет',
    'Requirement|Условие',
    'Item drop weight|Вес предмета',
    wikiStatus.verified
      ? 'Chance per kill|Шанс за убийство'
      : 'Estimated chance per kill (unverified)|Оценка шанса за убийство (не проверена)',
  ];
  page.headings = ['Where to find|Где искать', 'Drop pool|Пул добычи'];
  page.paragraphs = [
    alias
      ? `Atlas → Pinnacle, RL ${unlock}+. Bring ${need} × ${fragment} from Riven Guardians at RL ${fragmentLevel}+. Arena: ${land}.|Атлас → Pinnacle, RL ${unlock}+. Соберите ${need} × ${fragment} со стражей Riven на RL ${fragmentLevel}+. Арена: ${land}.`
      : location.zones.join(', '),
    'Weight is the item’s catalog weight. A dash means the per-kill chance is unknown.|Вес взят из каталога предметов. Прочерк означает, что шанс за убийство неизвестен.',
  ];
  if (location.raidMaps && Object.keys(location.raidMaps).length) {
    const maps = Object.entries(location.raidMaps)
      .map(([map, zones]) => map + ' → ' + zones.join(', '))
      .join('; ');
    page.raidMaps = location.raidMaps;
    page.keys = (page.keys || '') + ' ' + maps;
  }
  if (alias) {
    page.category = 'bosses';
    page.group = 'pinnacleBosses';
    page.related = [page.relatedGuide].filter(Boolean);
    page.relatedGuide = PINNACLE_ID;
    page.aliases = [alias, fragment];
    page.preview = [land, 'RL ' + unlock + '+', fragment].join(' · ');
    page.pinnacle = { land, fragment, need, level: unlock, from: fragmentLevel };
    page.paragraphs[1] =
      'One main reward per clear. If the signature roll misses, the game chooses uniformly among the eligible alternatives. The table assumes all listed alternatives are enabled. Chase items roll separately once their RL requirement is met.|Одно основное вознаграждение за победу. Если именной предмет не выпал, игра равновероятно выбирает один из доступных альтернативных предметов. Расчёт приведён для полного пула. Дополнительные chase-предметы разыгрываются отдельно при достижении указанного RL.';
  }
  if (total) {
    page.signatureItems = [...sigWeights].map(([id, weight]) => ({
      id,
      weight,
      level: itemsById.get(id)?.level,
      name: itemsById.get(id)?.name || id,
    }));
    page.headers.push('Chance within signature pool|Шанс внутри именного пула');
    page.headings.push('Signature reward|Именная награда');
    page.paragraphs.push(
      'Shares assume every listed signature item is eligible. The game checks level eligibility and rolls the reward separately. If fewer items qualify, the remaining weights are renormalized.|Доли рассчитаны для случая, когда доступны все именные предметы босса. Игра проверяет доступность по уровню и отдельно разыгрывает саму награду. Если часть предметов исключена, доли оставшихся пересчитываются.',
    );
  }
  dropSourcePages.set(name, page);
  if (alias) dropSourcePages.set(alias, page);
}
export const worldDropPage = wikiRecords.find((g) => g.id === 'world');
const worldWeight = worldDropPage.rows.reduce((sum, [, weight]) => sum + Number(weight), 0);
worldDropPage.headers.push('Share of listed weights|Доля веса в таблице');
worldDropPage.rows = worldDropPage.rows.map(([name, weight]) => {
  const pct = (100 * Number(weight)) / worldWeight;
  return [name, weight, pct.toFixed(3) + '%|' + pct.toFixed(3).replace('.', ',') + '%'];
});
worldDropPage.headings = [
  'One unique roll|Один бросок на уник',
  'From a monster kill|От убийства монстра',
];
worldDropPage.paragraphs = [
  'For a weighted pick, divide the item’s effective weight by the sum of all eligible weights. The table uses every listed entry at base weight. In a favoured biome the game multiplies each favoured weight by 4 before the pick, changing the denominator too.|При взвешенном выборе шанс предмета равен его итоговому весу, делённому на сумму весов всех допущенных предметов. В таблице приведена доля среди всех перечисленных уников при базовых весах. В предпочтительном биоме игра умножает вес каждого подходящего уника на 4, поэтому меняется и сумма весов.',
  'The game rolls rarity separately. At the level-75 point of the ordinary gear rarity table, the Unique weight is 0.01793 out of 23.18538, about 0.0773% per unmodified rarity roll. A kill must first award a gear roll. Level, monster type, map bonuses and special rewards affect which rolls apply. Sources: scaling.json (Loot) and place_leans126.json.|Игра отдельно определяет редкость. В строке 75-го уровня таблицы обычной экипировки вес Unique равен 0,01793 из 23,18538. Это около 0,0773% за один бросок редкости без модификаторов. Сначала монстр должен дать бросок экипировки. Уровень, тип монстра, бонусы карты и особые награды влияют на применимые броски. Источники: scaling.json (Loot) и place_leans126.json.',
];

worldDropPage.headings.push(
  'Map and monster modifiers|Что меняют карта и монстр',
  'Named drops per kill|Уники за убийство конкретного босса',
);
worldDropPage.paragraphs.push(
  'Ordinary random uniques unlock at monster level 5. For one ordinary gear attempt, multiply its gear-drop probability by the probability of a unique on that roll and the item’s share among eligible uniques. Slot selection and level can restrict the candidates. In the Massadian Fire Lands both Wildfire Coil and Rampart of Embers get ×4 weight in the unique pick. A Guardian has separate red rolls: the game log records +25% Guardian red chance with one intact sigil, and the per-slot bonus also applies to the Core jackpot. The recorded RedRate103 global multiplier was ×0.50. The published table alone cannot establish the final per-kill probability.|Обычный случайный уник доступен с 5-го уровня монстра. Для одной попытки умножаются три вероятности: получить бросок экипировки, получить на нём уник и выбрать нужный предмет среди допущенных. Слот и уровень могут ограничивать выбор. В Massadian Fire Lands у Wildfire Coil и Rampart of Embers вес при выборе уника умножается на 4. У Стража отдельные броски: с одной целой печатью журнал показывает +25% к шансу красного предмета Стража. Бонус за слоты действует и на джекпот Ядра. В проверенном журнале глобальный множитель RedRate103 равен ×0,50. Для итогового шанса за убийство одной таблицы весов недостаточно.',
  namedDropExamples(dropCatalog),
);

// The installed Items/affixes_riven95.json documents the natural promotion threshold.
database.push({
  id: 'riven-t0-drops',
  category: 'loot',
  group: 'sources',
  title:
    'T0 drops: Riven modifiers|Дроп T0: модификаторы Riven|T0 掉落：Riven 词缀|T0 드롭: Riven 속성',
  recipe: 'T0 drops',
  keys: 'mod tiers tier 0 т0 тир 0 уровень локации уровень рифта',
  imageSrc: './mechanics/world.webp',
  headings: ['Where to farm|Где фармить|刷取地点|파밍 장소'],
  paragraphs: [
    'From Rupture Level 120, an eligible T1 modifier on dropped gear can become a Riven (T0) modifier. RL 120 is the map threshold. All 71 Riven T0 entries in the item table list item level 84. The game table does not specify the chance per drop.|Начиная с Rupture Level 120 подходящий мод T1 на выпавшей экипировке может стать Riven (T0). RL 120 — порог карты. У всех 71 модификаторов Riven T0 в таблице предметов указан уровень предмета 84. Таблица игры не указывает шанс на один выпавший предмет.|从裂隙等级 120 起，掉落装备上符合条件的 T1 词缀有机会升为 Riven（T0）。RL 120 是地图门槛。物品表中全部 71 个 Riven T0 词缀的物品等级均为 84。游戏表未注明每次掉落的概率。|균열 레벨 120부터 드롭 장비의 해당 T1 속성이 Riven(T0)으로 승급할 수 있습니다. RL 120은 지도 기준입니다. 아이템 표에서 Riven T0 속성 71개의 아이템 레벨은 모두 84입니다. 게임 표에는 드롭당 확률이 명시되어 있지 않습니다.',
  ],
});

const rateGroups = {
  Unique: 'Uniques|Уники',
  Base: 'Bases|Базы',
  Gem: 'Skill gems|Камни умений',
  Support: 'Supports|Камни поддержки',
  runes: 'Runes|Руны',
  jewels: 'Jewels|Самоцветы',
  Flask: 'Unique flasks|Уникальные флаконы',
};
for (const [group, label] of Object.entries(rateGroups)) {
  const title = 'Drop rates · ' + label.replace('|', '|Шансы выпадения · ');
  const rows = [];
  const variants = {};
  for (const item of dropCatalog.filter((item) => item.group === group)) {
    const start = rows.length;
    const signaturePages =
      group === 'Unique'
        ? (uniqueDrops[item.id]?.sources || [])
            .map((source) => dropSourcePages.get(source.split(' · ')[0]))
            .filter((page) => page?.signatureItems?.some((reward) => reward.id === item.id))
        : [];
    for (const page of new Set(signaturePages)) {
      rows.push([
        item.name,
        page.title,
        String(item.weight ?? '—'),
        'Calculate for this kill|Расчёт для этого убийства',
      ]);
    }
    if (!item.rates.length && !signaturePages.length)
      rows.push([item.name, '—', String(item.weight ?? '—'), '—']);
    for (const rate of item.rates) {
      const requirement = [
        rate.source.replaceAll('_', ' '),
        rate.minRL && 'RL ≥ ' + rate.minRL,
        rate.belowRL && 'RL < ' + rate.belowRL,
        rate.minRT && 'RT ≥ ' + rate.minRT,
      ]
        .filter(Boolean)
        .join(' · ');
      const chance = isPinnacleChaseRate(rate)
        ? pinnacleChaseChanceUnknown
        : rate.oneIn
          ? '1/' + rate.oneIn + ' (' + Number((100 / rate.oneIn).toPrecision(4)) + '%)'
          : rate.chance * 100 + '%';
      rows.push([item.name, requirement, String(item.weight ?? '—'), chance]);
    }
    if (group === 'Unique')
      for (const row of rows.slice(start)) (variants[JSON.stringify(row)] ||= []).push(item.id);
  }
  database.push({
    variants,
    id: 'drop-catalog-' + group,
    category: 'loot',
    group: 'sources',
    title,
    recipe: title.split('|')[0],
    headers: [
      'Item|Предмет',
      'Drop source and conditions|Источник и условия',
      'Catalog weight|Вес в каталоге',
      'Base chance per eligible kill|Базовый шанс за подходящее убийство',
    ],
    headings: ['How to read|Как читать'],
    paragraphs: [
      'A dash means no verified item-specific rate for this kill.|Прочерк означает, что для предмета нет подтверждённого шанса за это убийство.',
    ],
    imageSrc: './mechanics/world.webp',
    rows,
  });
}

// Keep the boss summary and individual cards on the same drop catalog.
const bossDropOverview = database.find((page) => page.id === 'boss-drops');
if (bossDropOverview) {
  const rows = new Map();
  bossDropOverview.variants = {};
  for (const [id, drop] of Object.entries(uniqueDrops)) {
    const item = itemsById.get(id);
    if (!drop.bossDrop || !drop.sources?.length || !item) continue;
    const row = [item.name, drop.sources.join(', ')];
    const key = JSON.stringify(row);
    rows.set(key, row);
    (bossDropOverview.variants[key] ||= []).push(id);
  }
  bossDropOverview.rows = [...rows.values()];
}
const uniqueDropCatalog = database.find((page) => page.id === 'drop-catalog-Unique');
if (uniqueDropCatalog)
  uniqueDropCatalog.rows = [
    ...new Map(uniqueDropCatalog.rows.map((row) => [JSON.stringify(row), row])).values(),
  ];

export const uniquePages = new Map();
const ratesById = new Map(
  dropCatalog.filter((r) => r.group === 'Unique').map((r) => [r.id, r.rates]),
);
const basesById = new Map(cubeItems.bases.map((base) => [base.id, base]));
const exampleZones = [
  STANDARD_CORE_LAND,
  ...Object.keys(bossRewards.pools)
    .filter((k) => k.startsWith('land:'))
    .map((k) => k.slice(5)),
];
const coreExamples = exampleZones.map(
  (land) =>
    new Map(
      coreRoll({ slots: 0, rl: 200, depth: 200, level: 84, land }).map((row) => [row.id, row]),
    ),
);
for (const item of cubeItems.uniques) {
  const drop = uniqueDrops[item.id];
  const base = basesById.get(item.base)?.name || item.base;
  const sources = [...(drop?.sources || [])];
  if (drop?.favoured?.zone) {
    const { zone, weightMultiplier } = drop.favoured;
    sources.push(
      zone +
        ' · ' +
        drop.weight +
        ' × ' +
        weightMultiplier +
        ' = ' +
        drop.weight * weightMultiplier,
    );
  }
  const title = uniqueItemTitle(item);
  const page = {
    id: 'unique-' + item.id,
    category: 'uniqueItems',
    group: 'uniqueItems',
    title,
    recipe: item.name,
    keys: [
      item.id,
      base,
      ...sources,
      ...(basesById.get(item.base)?.implicit || []),
      ...(item.lines || []).filter(hasDisplayableUniqueMod).map(formatUniqueMod),
    ].join(' '),
    imageSrc: itemIcon(item.base, item.id),
    headings: ['Base|База', 'Drop pool|Пул выпадения', 'Known sources|Известные источники'],
    paragraphs: [
      base,
      [drop?.pool, drop?.weight != null ? 'Weight ' + drop.weight + '|Вес ' + drop.weight : '']
        .filter(Boolean)
        .join(' · ') || 'Unknown|Нет данных',
      sources.join(', ') || 'No recorded source|Источник неизвестен',
    ],
    related: [
      ...new Set(
        sources.map((source) => dropSourcePages.get(source.split(' · ')[0])?.id).filter(Boolean),
      ),
    ],
    headers: [],
    rows: [],
    uniqueId: item.id,
    sourceLines: uniqueSourceLines(drop),
  };
  if (drop?.pool && drop?.weight != null)
    page.paragraphs[1] =
      drop.pool + ' · Weight ' + drop.weight + '|' + drop.pool + ' · Вес ' + drop.weight;
  page.headings.push('Required level|Требуемый уровень');
  page.paragraphs.push(String(item.level ?? '—'));
  if (drop?.weight === 0)
    page.paragraphs[1] = 'Outside the world pool · weight 0|Вне общего пула · вес 0';
  if (drop?.favoured?.zone === 'The Core') {
    page.headings.push('Where to farm|Где фармить');
    const multiplier = drop.favoured.weightMultiplier;
    page.paragraphs.push(
      'Place a Core Sigil in the map’s Core slot and enter The Core. When this item is eligible for a weighted unique drop there, its weight is multiplied by ' +
        multiplier +
        '.|' +
        'Поставьте Core Sigil в слот Core на карте и войдите в The Core. Если предмет доступен при взвешенном выборе уника в этой зоне, его вес умножается на ' +
        multiplier +
        '.',
    );
  }
  const rates = ratesById.get(item.id) || [];
  page.dropRoutes = buildDropRoutes(item.id, page.sourceLines, rates, bossLocations);
  if (rates.length)
    page.paragraphs[2] =
      [...new Set(sources.map((s) => s.replace(/ · (?:RL |RT |1\/).*$/, '')))].join(', ') ||
      page.paragraphs[2];
  const verifiedRates = rates.filter((rate) => !isPinnacleChaseRate(rate));
  if (verifiedRates.length) {
    page.headings.push('Verified drop rolls|Подтверждённые броски');
    page.paragraphs.push(
      verifiedRates
        .map((r) =>
          [
            r.source.replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
            r.minRL && 'RL ≥ ' + r.minRL,
            r.belowRL && 'RL < ' + r.belowRL,
            r.minRT && 'RT ≥ ' + r.minRT,
            r.oneIn
              ? Number((100 / r.oneIn).toPrecision(4)) + '% (1/' + r.oneIn + ')'
              : 100 * r.chance + '%',
          ]
            .filter(Boolean)
            .join(' · '),
        )
        .join('; '),
    );
  }
  if (drop?.pool === 'Primal' && sources.includes('Riven Lord')) {
    page.headings.push('Where to farm|Где фармить');
    const lordChance = (lang) =>
      bossRewards.lordPrimal.toLocaleString(lang, { style: 'percent', maximumFractionDigits: 4 });
    page.paragraphs.push(
      `Open The Core with a Core Sigil in a map's Core slot, or kill a Riven Lord in the Atlas. Each Lord has a ${lordChance('en')} chance to roll the Primal pool. An ordinary eligible unique roll can also become Primal (0.02% from ilvl 61). The item must qualify for that roll.|Откройте Ядро, вставив Core Sigil в слот Core на карте, или убейте Ривен-лорда в Атласе. У каждого лорда есть ${lordChance('ru')} на бросок по пулу Primal. Обычный бросок уника с ilvl 61 также может стать Primal с шансом 0,02%. Для конкретного предмета должен подходить уровень добычи.`,
    );
  }
  const guardians = [...new Set(sources.map((source) => dropSourcePages.get(source)))].filter(
    (source) => source?.signatureItems?.some((reward) => reward.id === item.id),
  );
  for (const guardian of guardians) {
    const level = Math.max(1, item.level || 1);
    const roll = guardianRoll(guardian.signatureItems, {
      hero: level,
      monster: level,
      itemLevel: level,
      rarity: 0,
      sigilBonus: 0,
      favour: false,
    });
    const chance = roll.items.find((reward) => reward.id === item.id).chance;
    const percent = (lang) =>
      chance.toLocaleString(lang, { style: 'percent', maximumSignificantDigits: 4 });
    page.headings.push('Ordinary Guardian kill · example|Обычное убийство стража · пример');
    page.paragraphs.push(
      estimate.en +
        guardian.title.split('|')[0] +
        ' · ' +
        percent('en') +
        ' (hero, monster and drop level ' +
        level +
        ', no rarity, sigil bonus or Favour).|' +
        estimate.ru +
        (guardian.title.split('|')[1] || guardian.title.split('|')[0]) +
        ' · ' +
        percent('ru') +
        ' (герой, монстр и добыча уровня ' +
        level +
        ', без бонусов редкости, печатей и Благосклонности).',
    );
  }
  const examples = exampleZones.map((zone, i) => [zone, coreExamples[i].get(item.id)]);
  if (examples.some(([, reward]) => reward)) {
    const summary = (lang) => coreExampleSummary(examples, lang);
    page.headings.push('Core reward per kill|Награда за убийство Ядра');
    page.paragraphs.push(
      coreEstimateCaveat.en +
        ' ' +
        summary('en') +
        ' (ilvl 84, RL 200, depth 200, 0 intact slots).|' +
        coreEstimateCaveat.ru +
        ' ' +
        summary('ru') +
        ' (ilvl 84, RL 200, глубина 200, целых печатей 0).',
    );
  } else if (item.id === 'oathborn_stride_of_the_first_oath') {
    // Drop odds shown explicitly for this unique in the Patch 104 in-game tooltip.
    page.headings.push('Drop chance (game tooltip)|Шанс выпадения (подсказка игры)');
    page.paragraphs.push(
      '1 in 200,000 Guardian kills in Ruptures at RL 100+. This is per Guardian, not per map.|1 из 200 000 убийств Стража в разломах от RL 100. Это шанс за Стража, а не за карту.',
    );
  } else if (!rates.length && !guardians.length) {
    page.headings.push('Drop chance|Шанс выпадения');
    page.paragraphs.push(
      page.related.some((id) =>
        database.find((p) => p.id === id)?.signatureItems?.some((reward) => reward.id === item.id),
      )
        ? 'Depends on kill conditions. Open the Guardian below to calculate the chance.|Зависит от условий убийства. Откройте страницу стража ниже для расчёта.'
        : 'No verified fixed rate for this item.|Фиксированный шанс для предмета не подтверждён.',
    );
  }
  uniquePages.set(item.id, page);
  database.push(page);
}

const pinnacleOverview = database.find((page) => page.id === PINNACLE_ID);
const pinnacleTable = pinnacleLootTable(uniquePages.values(), bossLocations);
if (pinnacleTable.rows.length) {
  pinnacleOverview.damageTables = [...(pinnacleOverview.damageTables || []), pinnacleTable];
  pinnacleOverview.related = [
    ...(pinnacleOverview.related || []),
    GATE_BOSSES_ID,
    ...database.filter((page) => page.pinnacle).map((page) => page.id),
  ];
}

const rivenLordOverview = database.find((page) => page.id === RIVEN_LORDS_ID);
const lordLoot = rivenLordLootTable(uniquePages.values());
if (lordLoot.rows.length) rivenLordOverview.damageTables = [lordLoot];
if (Number.isFinite(bossRewards.lordPrimal)) {
  const poolChance = (lang) =>
    bossRewards.lordPrimal.toLocaleString(lang, { style: 'percent', maximumFractionDigits: 4 });
  rivenLordOverview.headings = ['Primal pool|Пул Primal|Primal 掉落池|Primal 드롭 풀'];
  rivenLordOverview.paragraphs = [
    'Each Riven Lord has a ' +
      poolChance('en') +
      ' chance to roll the Primal pool. That is not the chance of any individual item. The table lists separately verified odds per eligible kill.|У каждого Владыки Ривен шанс ' +
      poolChance('ru') +
      ' на бросок по пулу Primal. Это не шанс выпадения конкретного предмета. В таблице отдельно показаны подтверждённые шансы за подходящее убийство.',
  ];
}
rivenLordOverview.notes = [
  ...(rivenLordOverview.notes || []),
  [
    'Riven Lord fights · Patch 114|Бои с Владыками Ривен · патч 114|Riven Lord 战斗 · 补丁 114|Riven Lord 전투 · 패치 114',
    'Riven Lords enrage after 2 minutes, up from 90 seconds. In Torment, the Riven Lord becomes available when the normal progress bar fills. A full clear is not required.|Владыки Ривен впадают в ярость через 2 минуты вместо 90 секунд. В Torment Владыка Ривен становится доступен при заполнении обычной шкалы прогресса. Полная зачистка не нужна.|Riven Lord 的狂暴时间从 90 秒延至 2 分钟。在 Torment 中，普通进度条填满后即可挑战 Riven Lord，无需全清。|Riven Lord는 90초 대신 2분 후 격노합니다. Torment에서는 일반 진행 막대가 차면 Riven Lord에게 도전할 수 있으며, 모든 몬스터를 처치할 필요는 없습니다.',
  ],
];
rivenLordOverview.related = [
  ...(rivenLordOverview.related || []),
  'riven-atlas',
  GATE_BOSSES_ID,
  'patch-114',
];

const rewardConditions = {
  jackpot: ['jackpot', 'джекпот', '大奖', '잭팟'],
  'wave chest': ['wave chest', 'сундук за волны', '波次宝箱', '웨이브 상자'],
  'any kill in eligible Ruptures': [
    'any kill in eligible Ruptures',
    'любое убийство в подходящих разломах',
    '在符合条件的裂隙中击杀任意敌人',
    '조건에 맞는 균열에서 적 처치',
  ],
};

function rewardLocations(locations) {
  return [0, 1, 2, 3]
    .map((language) =>
      locations
        .map((location) =>
          location
            .split(' · ')
            .map((part) => {
              if (part.startsWith('×'))
                return (
                  ['pool weight', 'вес в пуле', '掉落池权重', '드롭 풀 가중치'][language] +
                  ' ' +
                  part
                );
              return rewardConditions[part]?.[language] ?? part;
            })
            .join(' · '),
        )
        .join(', '),
    )
    .join('|');
}

// Keep reward conditions from the catalog, including jackpots and wave chests.
for (const guide of database.filter((entry) => entry.category === 'mechanics')) {
  const sources = new Set([
    ...[...dropSourcePages].filter(([, page]) => page.id === guide.id).map(([name]) => name),
  ]);
  const drops = [];
  const rows = [];
  for (const page of uniquePages.values()) {
    const drop = uniqueDrops[page.uniqueId];
    const locations = (drop?.sources || []).filter((name) => sources.has(name.split(' · ')[0]));
    if (drop?.favoured && sources.has(drop.favoured.zone))
      locations.push(drop.favoured.zone + ' · ×' + drop.favoured.weightMultiplier);
    if (!locations.length) continue;
    drops.push(page);
    rows.push([
      page.title,
      page.paragraphs[0],
      rewardLocations(locations),
      drop.flags?.includes('Chase') ? 'Chase' : '—',
    ]);
  }
  if (!rows.length) continue;
  guide.damageTables = [
    ...(guide.damageTables || []),
    {
      group: 'uniqueItems',
      title: 'Unique drops|Уникальная добыча|暗金掉落|고유 아이템 드롭',
      headers: [
        'Unique|Уник|暗金|고유 아이템',
        'Base|База|基底|베이스',
        'Source|Источник|来源|출처',
        'Chase',
      ],
      rows,
      targets: new Map(rows.map((row, i) => [row, drops[i].id])),
    },
  ];
}

// Source overview tables share the same catalog identities as their item cards.
const byTitle = new Map();
for (const item of cubeItems.uniques) {
  if (!byTitle.has(item.name)) byTitle.set(item.name, []);
  byTitle.get(item.name).push(item.id);
}
for (const page of database) {
  if (
    !page.rows?.length ||
    !['Known sources', 'Source', 'Drop source'].includes(page.headers?.[1]?.split('|')[0])
  )
    continue;
  const hasWeight = page.headers.some((h) => /weight/i.test(h));
  page.headers = [
    ...page.headers,
    ...(hasWeight ? [] : ['Catalog weight|Вес в каталоге']),
    wikiStatus.verified
      ? 'Chance by source|Шанс по источнику'
      : 'Estimated chance by source (unverified)|Оценка шанса по источнику (не проверена)',
  ];
  const variants = {};
  const dropOverview = new Map();
  page.rows = page.rows.map((row) => {
    const knownIds = page.variants?.[JSON.stringify(row)];
    const ids = knownIds?.length
      ? knownIds
      : (byTitle.get(row[0]) || []).filter(
          (id) =>
            page.id !== 'boss-drops' || (uniqueDrops[id]?.sources || []).join(', ') === row[1],
        );
    const weights = new Set(ids.map((id) => uniqueDrops[id]?.weight).filter((w) => w != null));
    const listedSources = new Set();
    const chances = new Set();
    const coreChances = new Set();
    for (const id of ids) {
      const sources = uniqueDrops[id]?.sources || [];
      const fullList = row[1] === sources.join(', ');
      for (const src of sources) {
        const source = src.split(' · ')[0];
        if (!fullList && row[1] !== src && row[1] !== source) continue;
        listedSources.add(fullList ? src : row[1]);
        if (source === 'The Core' && coreExamples[0].has(id)) {
          const value = coreExamples[0]
            .get(id)
            .chance.toLocaleString('en', { style: 'percent', maximumFractionDigits: 4 });
          coreChances.add((ids.length > 1 ? uniquePages.get(id).title + ' · ' : '') + value);
        }
        const odds = src.match(/1\/[\d,]+/);
        if (odds) chances.add(source + ' · ' + odds[0]);
        const boss = dropSourcePages.get(source);
        if (/chance per kill/i.test(boss?.headers?.[3] || '')) {
          for (const reward of boss.rows.filter(
            (r) => boss.variants?.[JSON.stringify(r)]?.includes(id) && r[3] !== '—',
          ))
            chances.add(source + ' · ' + reward[3]);
        }
      }
    }
    const estimates = [...chances].map((line) => {
      const [source, rate, ...conditions] = line.split(' · ');
      return { label: source + ' · ' + rate, detail: conditions.join(' · ') };
    });
    if (coreChances.size) {
      const label = 'The Core · ' + [...coreChances].join(' / ');
      const detail =
        'ilvl 84 · RL 200 · depth 200 · 0 intact slots · Standard Core|ilvl 84 · RL 200 · глубина 200 · 0 целых слотов · обычное Ядро|物品等级 84 · 裂隙等级 200 · 深度 200 · 0 个完好插槽 · 普通核心|아이템 레벨 84 · 균열 레벨 200 · 깊이 200 · 온전한 슬롯 0개 · 일반 코어';
      const note =
        coreEstimateCaveat.en +
        '|' +
        coreEstimateCaveat.ru +
        '|未经验证的估算，未计入核心压力。|검증되지 않은 추정치이며 코어 압력은 반영하지 않았습니다.';
      estimates.push({ label, detail, note });
      chances.add(label + ' (' + detail.split('|')[0] + '). ' + coreEstimateCaveat.en);
    }
    const cells = [
      ...row,
      ...(hasWeight ? [] : [[...weights].join(' / ') || '—']),
      [...chances].join('; ') || 'Unknown|Нет данных',
    ];
    if (ids.length) variants[JSON.stringify(cells)] = ids;
    const sources = [...listedSources].map((text) => {
      const [label, ...conditions] = text.split(' · ');
      return { label, detail: conditions.join(' · ') };
    });
    if (sources.length || estimates.length)
      dropOverview.set(cells, { 1: sources, [cells.length - 1]: estimates });
    return cells;
  });
  page.variants = variants;
  page.dropOverview = dropOverview;
}
applyWikiDiscovery(database);

export function movedBossArticle(category, id) {
  const resolvedId = category === 'codex' ? codexRedirects.get(id) || id : id;
  return database.find(
    (page) =>
      page.category === 'bosses' &&
      page.id === resolvedId &&
      ((category === 'codex' && (page.id === PINNACLE_ID || page.id === RIVEN_LORDS_ID)) ||
        (category === 'loot' && page.pinnacle)),
  );
}

export function recordFor(entry) {
  return (
    patchNoteFor(entry) ||
    database.find(
      (g) => g === entry || (g.category === entry.category && g.id === entry.id && g.id),
    ) ||
    movedBossArticle(entry.category, entry.id) ||
    cubeRecords.find((g) => g.recipe === entry.recipe)
  );
}
export function currenciesFor(entry) {
  const words = [entry.ingredients, entry.outcome, entry.uses].join(' ').toLowerCase();
  return currencyGuides.filter(
    (c) =>
      entry.costs?.some(([id]) => id === c.id) ||
      new RegExp('\\b' + c.title.toLowerCase() + 's?\\b').test(words),
  );
}

const cubeCosts = {
  'Base Ascension': { 'Rune III+': 1, 'Cut+ jewel': 2 },
  Retempering: { 'Rune II+': 2, 'Cut+ jewel': 1 },
  "Runesmith's Base": { 'Identical rune I': 2 },
  "Runesmith's Count": { 'Identical rune I': 3 },
  'Idol Merging': { 'Any jewel': 1 },
  'Idol Fusing': { 'Cut+ jewel': 1 },
  Oathsworn: { 'Rune V+': 1, core_ember: 3 },
  'Resist Turning': { 'Rune I–IV': 1, core_ember: 1 },
  'Idol Resist Turning': { 'Rune I–IV': 2, core_ember: 1 },
  Regrading: { 'Rune II+': 1, 'Cut+ jewel': 1 },
  'Regrading, Grade 90+': { 'Rune III+': 1, 'Cut+ jewel': 2 },
  'Red Reawakening': { 'Cut+ jewel': 2 },
  'Red Retempering': { 'Rune IV+': 1, 'Faceted+ jewel': 1 },
  'Dwarven Carving': { 'Rune III–IV': 1, 'Cut+ jewel': 2 },
  'Socket Boring': { 'Any rune': 1, 'Any jewel': 1 },
  Oathmark: { 'Rune V+': 1, 'Radiant jewel': 1 },
  'Blank Slate': { 'Rune II+': 2 },
  'Idol Mending': { 'Rune III–IV': 1, 'Cut+ jewel': 1, core_ember: 2 },
  'Dwarven Mending': { 'Rune III–IV': 1, 'Cut+ jewel': 1, core_ember: 3 },
  'Idol Filling': { 'Rune III–IV': 1, 'Cut+ jewel': 2, core_ember: 4 },
  'Idol Tempering': { 'Rune III–IV': 1 },
  'Idol Turning': { 'Rune I–II': 1 },
  Awakening: { 'Cut+ jewel': 2 },
  Restring: { 'Any jewel': 1 },
  'Family Infusing': { 'Rough jewel': 2 },
  'Family Imbuing': { 'Any jewel': 1 },
  'Family Reforge': { 'Any jewel': 3 },
};
export const sessionRecipes = [
  ...forgeLabs,
  ...cubeRecords
    .filter((r) => cubeOps.has(r.recipe))
    .map((r) => ({ ...r, materialCosts: cubeCosts[r.recipe] })),
];
export const materialRecipes = cubeRecords.filter((r) => ['Runes', 'Jewels'].includes(r.family));
export const cubeWorkshops = [
  ...cubeLabs,
  ...cubeRecords.filter((r) => ['SigilBind', 'OathBind'].includes(r.op)),
  ...materialRecipes.filter((r) => !cubeLabs.some((l) => l.recipe === r.recipe)),
  ...sessionRecipes.filter(
    (r) => r.category === 'cube' && !cubeLabs.some((l) => l.recipe === r.recipe),
  ),
];
