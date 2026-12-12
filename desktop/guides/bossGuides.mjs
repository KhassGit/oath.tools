import { patch111GateLastStand } from './patch111.mjs';
import { patch112GuardianGateEnrage } from './patch112.mjs';

export const GATE_BOSSES_ID = 'gate-bosses';
export const RIVEN_LORDS_ID = 'codex-c30_hints_oath_goal168_Steps_0_Sub';

// GateFight records from the installed Patch 104 Rifts/bosses.json. These are
// confirmed variants, not a full on-screen rotation or an item drop table.
const gateVariants = [
  'mountain_king',
  'crystal_matriarch',
  'brass_colossus',
  'cyclops_tyrant',
  'shellback_tyrant',
  'drowned_captain',
  'weaver_queen',
  'oathsmith',
];

export function gateBossGuide(combatEntries) {
  const guardians = new Map(combatEntries.map((page) => [page.id, page]));
  const targets = new Map();
  for (const id of gateVariants) {
    const page = guardians.get('bestiary-g_' + id);
    if (page) targets.set([page.title], page.id);
  }
  // Verified in Patch 104 Gameplay/unlocks.json (dragonling and core_gift).
  // These are progression milestones, not the repeatable Guardian drop pool.
  const gateMilestones = [
    [
      'Gate 30|Врата 30|关门 30|관문 30',
      "Elysia's Dragonling egg|Яйцо дракончика Элизии|伊莉西亚的龙蛋|엘리시아의 새끼용 알",
      'Defeat Elysia|Победите Элизию|击败伊莉西亚|엘리시아 처치',
    ],
    [
      'Gate 50|Врата 50|关门 50|관문 50',
      'First Core Sigil|Первая печать Ядра|首枚核心印记|첫 코어 인장',
      'First kill of the Gate Guardian|Первое убийство Стража Врат|首次击杀关门守卫|관문 수호자 첫 처치',
    ],
  ];
  return {
    id: GATE_BOSSES_ID,
    category: 'bosses',
    group: 'gateBosses',
    recipe: 'Gate bosses',
    title: 'Gate bosses|Боссы Врат|关门首领|관문 보스',
    aliases: ['Gates', 'Oath-Eater', 'Боссы гейта'],
    keys: [...targets.keys(), ...gateMilestones].flat().join(' '),
    preview:
      'Fight Gate bosses to unlock harder Ruptures.|Боссы Врат открывают более сложные Разломы.|击败关门首领以解锁更难的裂隙。|관문 보스를 처치해 더 어려운 균열을 여세요.',
    imageSrc: './mechanics/boss.webp',
    headings: [
      'Unlock harder Ruptures|Открытие новых уровней Разлома|解锁更高难度裂隙|더 어려운 균열 열기',
      'Guardian and Gate enrage · Patch 112|Ярость Стражей и боссов Врат · патч 112|守护者与关门狂暴 · 补丁 112|수호자와 관문 격노 · 패치 112',
      'Last Stand on Gate cards · Patch 111|Last Stand на карточках Врат · патч 111|关门卡上的 Last Stand · 补丁 111|관문 카드의 Last Stand · 패치 111',
    ],
    paragraphs: [
      'Defeat a Gate boss to open harder Ruptures. Gate fights use Guardian variants; the list below shows the confirmed Gate variants, not an order of encounters or a loot pool.|Победите босса Врат, чтобы открыть более сложные Разломы. Во Вратах встречаются версии Стражей. Ниже подтверждённые варианты, а не порядок боёв или список добычи.|击败关门首领可解锁更高难度的裂隙。下表只列出已确认的守卫变体，并非遭遇顺序或掉落池。|관문 보스를 처치하면 더 어려운 균열이 열립니다. 아래는 확인된 수호자 변형 목록이며 전투 순서나 드롭 목록이 아닙니다.',
      patch112GuardianGateEnrage,
      patch111GateLastStand,
    ],
    damageTables: [
      {
        group: 'bestiary',
        title:
          'Confirmed Gate variants · Patch 104|Известные боссы Врат · патч 104|已确认的关门首领 · 补丁 104|확인된 관문 보스 · 패치 104',
        headers: ['Guardian|Страж|守卫|수호자'],
        rows: [...targets.keys()],
        targets,
      },
      {
        group: 'gateMilestones',
        title:
          'Progression rewards · Patch 104|Награды прогрессии · патч 104|进度奖励 · 补丁 104|진행 보상 · 패치 104',
        headers: [
          'Gate|Врата|关门|관문',
          'Reward|Награда|奖励|보상',
          'Condition|Условие|条件|조건',
        ],
        rows: gateMilestones,
      },
    ],
    related: [
      RIVEN_LORDS_ID,
      'boss-drops',
      'codex-c30_dragonling_passives',
      'core',
      'patch-112',
      'patch-111',
    ],
  };
}

function localize(parts, separator) {
  return [0, 1, 2, 3]
    .map((lang) =>
      parts
        .filter(Boolean)
        .map((text) => text.split('|')[lang] || text.split('|')[0])
        .join(separator),
    )
    .join('|');
}

export function pinnacleLootTable(items, locations) {
  const names = new Map([
    ['Any Pinnacle boss', 'Any Pinnacle boss|Любой босс Pinnacle|任意巅峰首领|모든 피너클 보스'],
  ]);
  for (const [name, encounter] of Object.entries(locations)) {
    if (!encounter.fragment || !encounter.alias) continue;
    names.set(name, name);
    names.set(encounter.alias, name);
    // Catalog rate labels can use a short form without the definite article.
    names.set(name.replace(/^The /, '').split(',')[0], name);
  }
  return encounterLootTable(
    items,
    'Pinnacle unique drops|Добыча Pinnacle|巅峰暗金掉落|피너클 고유 아이템 드롭',
    (route) => names.get(route.label),
    true,
  );
}

export function rivenLordLootTable(items) {
  return encounterLootTable(
    items,
    'Riven Lord drops|Добыча с Владык Ривен|裂隙领主掉落|리븐 군주 드롭',
    (route) => route.label === 'Riven Lord' && route.chance,
    false,
  );
}

function encounterLootTable(items, title, source, showBoss) {
  const targets = new Map();
  for (const item of items) {
    const seen = new Set();
    for (const route of item.dropRoutes || []) {
      const boss = source(route);
      if (!boss) continue;
      const row = [
        item.title,
        ...(showBoss ? [boss] : []),
        localize(route.conditions || [], ' · ') || '—',
        localize([route.chance, route.unit], ' · ') || '—',
      ];
      const key = JSON.stringify(row);
      if (seen.has(key)) continue;
      seen.add(key);
      targets.set(row, item.id);
    }
  }
  return {
    group: 'uniqueItems',
    title,
    headers: [
      'Unique|Уникальный предмет|暗金物品|고유 아이템',
      ...(showBoss ? ['Boss|Босс|首领|보스'] : []),
      'Conditions|Условия|条件|조건',
      'Chance|Шанс|概率|확률',
    ],
    rows: [...targets.keys()],
    targets,
  };
}
