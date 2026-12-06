import { indexGroups } from './indexGroups.mjs';
export const categories = {
  patchNotes: 'Patch Notes|Патчноуты|补丁说明|패치 노트',
  passiveNodes: 'Passive tree|Дерево пассивок|天赋树|패시브 트리',
  itemTypes: 'Item types|Типы предметов|物品类型|아이템 유형',
  damageTypes: 'Damage types|Типы урона|伤害类型|피해 유형',
  characterStats: 'Character stats|Статы персонажа|角色属性|캐릭터 능력치',
  uniqueItems: 'Uniques|Уники|暗金物品|고유 아이템',
  codex: 'Mechanics codex|Кодекс механик|机制百科|메커니즘 도감',
  flasks: 'Flasks & brews|Фласки и варка|药剂|플라스크',
  bestiary: 'Bestiary & defences|Монстры и защита|怪物与防御|몬스터와 방어',
  gems: 'Gems & supports|Гемы и саппорты|技能与辅助宝石|스킬 및 보조 젬',
  bases: 'Item bases|Базы предметов|物品基底|아이템 베이스',
  sigils: 'Sigils|Сигилы|印记|인장',
  activities: 'Map activities|Активности на карте|地图活动|지도 활동',
  mechanics: 'League mechanics|Лиг-механики|赛季机制|리그 메커니즘',
  bosses: 'Bosses|Боссы|首领|보스',
  loot: 'Drop rates & scaling|Дроп и скейлинг|掉率与成长|드롭률과 성장',
  cube: 'Cube|Куб|魔方|큐브',
  currency: 'Currencies|Валюты|货币|화폐',
  forge: 'Forge|Кузница|熔炉|대장간',
  uniques: 'Uniques & Vows|Уники и Vow|暗金与誓约|고유 장비와 서약',
  materials: 'Runes & jewels|Руны и самоцветы|符文与珠宝|룬과 주얼',
  idols: 'Idols|Идолы|神像|우상',
  gear: 'Equipment|Экипировка|装备|장비',
};
export const groups = {
  gameUpdates: 'Game updates|Обновления игры|游戏更新|게임 업데이트',
  keystones: 'Keystones|Кейстоуны|关键天赋|핵심 패시브',
  treePassives: 'Passives|Пассивки|天赋|패시브',
  gearTypes: 'Equipment|Экипировка|装备|장비',
  combatStats: 'Combat stats|Боевые характеристики',
  attributes: 'Attributes|Атрибуты|属性|능력치',
  uniqueItems: 'Unique items|Уникальные предметы|暗金物品|고유 아이템',
  runes: 'Runes|Руны|符文|룬',
  jewels: 'Jewels|Самоцветы|珠宝|주얼',
  dwarfRunes: 'Dwarven runes|Дворфийские руны|矮人符文|드워프 룬',
  glossary: 'Keywords|Ключевые слова|关键词|키워드',
  ...indexGroups,
  Life: 'Life|Здоровье|生命|생명력',
  Mana: 'Mana|Мана|魔力|마나',
  Utility: 'Utility|Утилити|功能|유틸리티',
  monsters: 'Monsters|Монстры|怪物|몬스터',
  monsterMods: 'Monster modifiers|Моды монстров|怪物词缀|몬스터 속성',
  defences: 'Defence layers|Слои защиты|防御层|방어',
  sources: 'Drop pools|Пулы выпадения|掉落池|드롭 풀',
  ruptures: 'Ruptures|Разломы|裂隙|균열',
  pinnacleBosses: 'Pinnacle|Пиннакл|巅峰|피너클',
  gateBosses: 'Gate|Врата|关门首领|관문',
  rivenLords: 'Riven Lords|Владыки Ривен|裂隙领主|리븐 군주',
  guardians: 'Guardians|Стражи|守卫|수호자',
  catacombs: 'Ancient Catacombs|Древние катакомбы|远古墓穴|고대 지하묘지',
  uses: 'Uses|Применение|用途|용도',
  operations: 'Crafts|Крафты|制作|제작',
  upgrade: 'Refine materials|Улучшение материалов|精炼材料|재료 정제',
  reroll: 'Reroll mods|Перекрутка модов|重掷词缀|옵션 재설정',
  target: 'Target crafting|Направленный крафт|定向制作|지정 제작',
  rarity: 'Change rarity|Повышение редкости|改变稀有度|희귀도 변경',
};
export function translate(text, lang) {
  const parts = text.split('|');
  return parts[{ en: 0, ru: 1, zh: 2, ko: 3 }[lang]] || parts[0];
}
export const normalizeWikiSearch = (text) =>
  text
    .toLowerCase()
    .replace(/['’‘ʼ＇]/gu, '')
    .replace(/(?<=\p{L})[-‐‑–](?=\p{L})/gu, ' ');

export function findGuides(guides, category, group, query) {
  const exact = normalizeWikiSearch(query).trim();
  const terms = exact.split(/\s+/).filter(Boolean);
  const matches = guides.filter((g) => {
    if ((category && g.category !== category) || (group && g.group !== group)) return false;
    if (!terms.length) return true;
    const text = normalizeWikiSearch(
      [
        categories[g.category],
        groups[g.group],
        g.recipe,
        g.title,
        g.ingredients,
        g.outcome,
        g.keys,
        ...(g.aliases || []),
        ...(g.searchAliases || []),
        ...(g.category === 'codex' || g.category === 'bosses'
          ? [g.headings, g.paragraphs, g.notes, g.playerExamples].flat(2)
          : []),
      ].join(' '),
    );
    return terms.every((term) => text.includes(term));
  });
  if (!exact) return matches;
  const rank = (guide) => {
    const titles = normalizeWikiSearch(guide.title).split('|');
    if (guide.category === 'itemTypes' && titles.includes(exact)) return -1;
    if (titles.includes(exact) || titles.includes(terms.join(''))) return 0;
    if (
      [...(guide.aliases || []), ...(guide.searchAliases || [])].some(
        (alias) => normalizeWikiSearch(alias).trim() === exact,
      )
    )
      return 1;
    if (titles.some((title) => title.startsWith(exact))) return 2;
    if (titles.some((title) => title.includes(exact))) return guide.uniqueId ? 3 : 4;
    return 5;
  };
  return matches.sort((a, b) => rank(a) - rank(b));
}
