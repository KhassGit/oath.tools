import { isPinnacleChaseRate, pinnacleChaseChanceUnknown } from './dropCardRoutes.mjs';
import { patch111PinnacleLife } from './patch111.mjs';
import { patch112PinnacleLife } from './patch112.mjs';

export const PINNACLE_ID = 'codex-c30_Steps_16_Text';

// This is an editorial fallback from the supplied Patch 113 notes, not an extracted table.
const fragmentNotesBuild = 113;
const fragmentNotesChance = 0.15;

export function pinnacleGuide(locations, { installedBuild } = {}) {
  const bosses = Object.entries(locations).filter(([, row]) => row.fragment && row.alias);
  const rule = bosses[0]?.[1];
  if (!rule) return {};
  const level = rule.fragmentLevel;
  const { need, unlock, fragmentChance, fragmentEvery, fragmentMilestoneFirst, atlasPinnacle } =
    rule;
  const fromInstalled =
    Number.isSafeInteger(installedBuild) && installedBuild >= fragmentNotesBuild;
  const chance = fromInstalled ? fragmentChance : fragmentNotesChance;
  const regular = (locale) =>
    Number.isFinite(chance) && chance >= 0 && chance <= 1
      ? chance.toLocaleString(locale, { style: 'percent', maximumFractionDigits: 4 })
      : null;
  const guaranteed =
    fragmentMilestoneFirst && Number.isSafeInteger(fragmentEvery) && fragmentEvery > 0;
  const atlasLabels = {
    Rarity: ['% increased item rarity', '% повышения редкости предметов'],
    GuardRolls: [' extra loot roll(s)', ' доп. бросок добычи'],
    GuardRares: [' extra rare item(s)', ' доп. редких предмета'],
  };
  const displayAtlas = () =>
    (atlasPinnacle || []).map(({ name, effects }) => {
      const [en, ru] = [0, 1].map((lang) =>
        effects.map(([stat, value]) => '+' + value + atlasLabels[stat][lang]).join(', '),
      );
      return [name, en + '|' + ru];
    });
  const dropsEn = [
    'Kill Riven Guardians from RL ' + level + '.',
    regular('en') &&
      (fromInstalled ? 'Installed build ' + installedBuild + ': ' : 'Patch 113 notes: ') +
        'regular kills, including repeats, have a ' +
        regular('en') +
        ' base chance.',
    guaranteed &&
      'The first clear at each eligible level divisible by ' + fragmentEvery + ' guarantees one.',
    'Pick up the fragment when it drops.',
  ];
  const dropsRu = [
    'Убивайте стражей Ривен с RL ' + level + '.',
    regular('ru') &&
      (fromInstalled
        ? 'Установленная сборка ' + installedBuild + ': '
        : 'По заметкам патча 113: ') +
        'базовый шанс за обычное убийство, в том числе повторное: ' +
        regular('ru') +
        '.',
    guaranteed &&
      'Первое прохождение каждого подходящего уровня, кратного ' +
        fragmentEvery +
        ', гарантирует фрагмент.',
    'Поднимите выпавший фрагмент.',
  ];
  const table = displayAtlas();
  return {
    aliases: ['Pinnacle Fragments', 'Pinnacle bosses', 'Пиннакл', 'Фрагменты Вершины'],
    preview:
      'Fragments, entry requirements and boss rewards.|Фрагменты, вход и награды боссов.|碎片、进入条件与首领奖励。|조각, 입장 조건, 보스 보상.',
    headings: [
      'Farm the fragments|Где фармить фрагменты',
      'Open the fight|Как открыть бой',
      'Atlas passives|Пассивки Атласа',
      'Sigils|Сигилы',
      'Catacombs · Patch 104 note|Катакомбы · примечание к патчу 104',
      'Life and enrage · Patch 112|Здоровье и ярость · патч 112|生命与狂暴 · 补丁 112|생명력과 격노 · 패치 112',
      'Historical encounter life · Patch 111|Прежнее здоровье в бою · патч 111|旧版遭遇战生命 · 补丁 111|이전 전투 생명력 · 패치 111',
    ],
    paragraphs: [
      dropsEn.filter(Boolean).join(' ') + '|' + dropsRu.filter(Boolean).join(' '),
      'At RL ' +
        unlock +
        ', select a map and click the Pinnacle node above the Catacombs gate. Use ' +
        need +
        ' fragments for that boss; the set is spent even if you lose.|С RL ' +
        unlock +
        ' выберите карту и нажмите узел Pinnacle над входом в Катакомбы. Нужно ' +
        need +
        ' фрагмента одного босса; набор тратится даже при поражении.',
      'The Lords nodes listed below improve loot from the Pinnacle fight, not fragment farming.|Ниже приведены узлы The Lords для добычи с самого Pinnacle. Бонуса к фрагментам не подтверждено.',
      'No direct fragment bonus is verified for Hoard or Fortune. Twin Guardians adds a second Guardian, but a separate fragment roll is unconfirmed. For fragments per hour, prioritize fast Guardian clears.|Прямой бонус к фрагментам от Hoard или Fortune не подтверждён. Twin Guardians добавляет второго стража, но отдельный бросок на фрагмент не подтверждён. Для фарма в час важнее быстро убивать стражей.',
      'Patch 104 added drops from Catacomb Guardians at RL 160+. It is a separate rule: the Riven odds and first-clear guarantee are not confirmed for Catacombs.|Патч 104 добавил дроп со Стражей Катакомб с RL 160. Это отдельное правило: шанс и гарантия первого прохождения для Стражей Ривен не подтверждены для Катакомб.',
      patch112PinnacleLife,
      patch111PinnacleLife,
    ],
    damageTables: [
      {
        group: 'bosses',
        title: 'Boss fragments and arenas|Фрагменты и арены боссов',
        headers: ['Boss|Босс', 'Fragment|Фрагмент', 'Arena|Арена'],
        rows: bosses.map(([name, data]) => [name, data.fragment, data.land]),
      },
      ...(table.length
        ? [
            {
              group: 'ruptures',
              title: 'The Lords: Pinnacle loot|The Lords: добыча Pinnacle',
              headers: ['Passive|Пассивка', 'Reward bonus|Бонус к наградам'],
              rows: table,
            },
          ]
        : []),
    ],
    related: ['summit-eighth-sigil-slot', 'rupture-sigils', 'patch-113', 'patch-112', 'patch-111'],
  };
}

export function updatePinnacleLessons(notes, locations) {
  const rule = Object.values(locations).find((row) => row.fragment && row.alias);
  if (!rule) return notes;
  return notes.map(([label, text]) => {
    if (/^RL \d+ · Pinnacle Fragments\b/.test(label))
      return [
        'RL ' + rule.fragmentLevel + ' · Pinnacle Fragments',
        'Riven Guardians can drop Pinnacle Fragments from RL ' +
          rule.fragmentLevel +
          '. See The Pinnacle for sources and conditions.',
      ];
    if (/^RL \d+ · The Pinnacle\b/.test(label))
      return [
        'RL ' + rule.unlock + ' · The Pinnacle',
        'Select a map card, then the Pinnacle node above the Catacombs gate. Bring ' +
          rule.need +
          ' fragments of one boss.',
      ];
    return [label, text];
  });
}

export function pinnacleNamedRewards(catalog, alias) {
  const source = alias?.toLowerCase().replaceAll(' ', '_');
  if (!source) return [];
  return catalog.flatMap((item) =>
    (item.rates || [])
      .filter((rate) => rate.source === source && isPinnacleChaseRate(rate))
      .map((rate) => ({
        id: item.id,
        name: item.name,
        level: rate.minRL,
        chance: pinnacleChaseChanceUnknown,
      })),
  );
}
