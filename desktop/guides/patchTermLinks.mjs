// Reviewed aliases override unique catalog titles; ambiguous names are not guessed.
export const patchTermTargets = [
  ['mechanics', 'cogfall-yards', 'The Cogfall Yards', 'Cogfall Yards'],
  ['mechanics', 'gnomes', 'The Gnome Realms', 'Gnome Realms', '侏儒王国'],
  [
    'mechanics',
    'tormented-oathbreak',
    'Tormented Oathbreak',
    'Tormented Oathbreak Core',
    'Cracked Oathstone',
    'треснувший Oathstone',
    '开裂的 Oathstone',
    '금이 간 Oathstone',
  ],
  [
    'bosses',
    'codex-c30_Steps_16_Text',
    'Pinnacle bosses',
    'Pinnacle-боссов',
    'Pinnacle 首领',
    'Pinnacle 보스의',
    'У Pinnacle-боссов',
  ],
  [
    'bosses',
    'gate-bosses',
    'Gate cards',
    'Карточка Врат',
    '关门卡',
    'Gate 카드에서',
    'Gate bosses',
    'боссы Врат',
    '关门首领',
    '관문 보스',
  ],
  ['bosses', 'codex-c30_hints_oath_goal168_Steps_0_Sub', 'Riven Lord', 'Riven Lords'],
  ['mechanics', 'riven-atlas', 'Riven Atlas', 'Атлас', 'Атласа', '裂隙地图集'],
  [
    'mechanics',
    'summit-eighth-sigil-slot',
    'the Summit',
    'Summit',
    'Uber Pinnacles',
    'Uber Pinnacle',
    '超级巅峰首领',
  ],
  [
    'codex',
    'codex-c30_hints_riftmap_first_Steps_0_AltSub',
    'Rupture Map',
    'карта разломов',
    'карту разломов',
    '裂隙地图',
    '균열 지도',
    '균열 지도를',
  ],
  [
    'codex',
    'codex-d1_collection_view',
    'The Collection',
    'Collection tab',
    'в коллекции',
    '컬렉션에',
  ],
  ['loot', 'chase-reds', 'Chase reds', 'Chase red', '追逐红装'],
  ['sigils', 'rupture-sigils', 'Tempered Sigils', 'закалённые сигилы', '淬炼印记', '강화 인장'],
  ['bestiary', 'bestiary-sunscar_colossus93', 'Sunscar Colossus'],
  ['gems', 'power_shot', 'Power Shot', 'Piercing Shot', '强力射击'],
  ['gems', 'split_shot', 'Split Shot', '分裂射击'],
  ['gems', 'summon_zombie', 'Raise Zombie'],
  ['gems', 'arc', 'Chain Lightning', '连锁闪电'],
  ['gems', 'frost_nova', 'Frost Nova', '冰霜新星'],
  ['gems', 'fuse_arrow', 'Fuse Arrow'],
  ['gems', 'ground_slam', 'Ground Slam'],
  ['gems', 'earthshatter', 'Earthshatter'],
  ['codex', 'slam-aftershock', 'Aftershock', 'Повторная волна', '余震', '여진'],
  ['codex', 'ailment-shock', 'Shock', 'Shocks', 'Шок', 'Шока', '感电', '감전'],
  [
    'codex',
    'spark-skills',
    'Spark',
    'Sparks',
    'Spark skills',
    'Навыки Spark',
    '火花技能',
    '스파크 스킬',
  ],
  [
    'codex',
    'warcries-and-banners',
    'Warcries and banners',
    'Warcry',
    'Warcries',
    'War cry',
    'War cries',
    'Banner',
    'Banners',
    'Боевые кличи и знамёна',
    '战吼和战旗',
    '함성과 깃발',
  ],
  ['gems', 'grave_reap', 'Gravereap'],
  ['gems', 'leap_slam', 'Leap Slam'],
  ['gems', 'arrow_rain', 'Rain of Arrows'],
  ['gems', 'caustic_arrow', 'Caustic Arrow'],
  ['gems', 'sentence_of_rot', 'Sentence of Rot'],
  ['codex', 'dragonling-paladin_a2_hammerbearer_war', 'Orbit of the Forge'],
  ['passiveNodes', 'passive-aegis_rebuke', 'Aegis Rebuke'],
  ['passiveNodes', 'passive-oath_of_the_red_harvest', 'Oath of the Red Harvest'],
  ['passiveNodes', 'passive-r113_persona_rang_wildquiver', 'Wild Quiver'],
  ['uniqueItems', 'unique-halo_of_the_restless_saint', 'Halo of the Restless Saint'],
  ['uniqueItems', 'unique-heart_of_the_white_silence', 'Heart of the White Silence'],
  [
    'uniqueItems',
    'unique-community_wild_trogs_thunderchord',
    "Wild Trog's Thunderchord",
    'Wild Trog’s Thunderchord',
    'Thunderchord',
  ],
  ['uniqueItems', 'unique-the_oath_unspoken', 'The Oath Unspoken'],
];

const autoCategories = new Set([
  'gems',
  'uniqueItems',
  'itemTypes',
  'mechanics',
  'codex',
  'passiveNodes',
  'bestiary',
  'sigils',
  'damageTypes',
  'characterStats',
]);
const wordCategories = new Set(['gems', 'uniqueItems', 'bestiary']);
const canonical = (s) =>
  s
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[‐‑‒–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const matcher = (label) =>
  escape(label).replace(/'/g, "['‘’]").replace(/-/g, '[-‐‑‒–—]').replace(/ /g, '\\s+');
const cached = new WeakMap();

function termIndex(catalog) {
  const identities = new Map(catalog.map((row) => [row.category + ':' + row.id, row]));
  const names = new Map();
  for (const row of catalog) {
    if (!autoCategories.has(row.category) || typeof row.title !== 'string') continue;
    for (const title of row.title.split('|')) {
      const label = canonical(title);
      const nonLatin = /[\p{Script=Han}\p{Script=Hangul}]/u.test(label);
      // Avoid auto-linking common single-word nouns from broad mechanics/stat pages.
      if (
        label.length > 120 ||
        (!label.includes(' ') &&
          !(wordCategories.has(row.category) && label.length >= (nonLatin ? 2 : 4)))
      )
        continue;
      const previous = names.get(label);
      if (previous === null) continue;
      if (previous && (previous.id !== row.id || previous.category !== row.category))
        names.set(label, null);
      else if (!previous) names.set(label, row);
    }
  }
  for (const [category, id, ...labels] of patchTermTargets) {
    // A reviewed alias wins. If its article is unavailable, don't link it to a lookalike.
    for (const label of labels) names.set(canonical(label), identities.get(category + ':' + id));
  }

  return {
    names,
    pattern: new RegExp(
      '(?<![\\p{Script=Latin}\\p{Script=Cyrillic}\\p{N}_])(' +
        [...names.keys()]
          .sort((a, b) => b.length - a.length)
          .map(matcher)
          .join('|') +
        ')(?![\\p{Script=Latin}\\p{Script=Cyrillic}\\p{N}_])',
      'giu',
    ),
  };
}

export function patchTermSegments(text, catalog) {
  let index = cached.get(catalog);
  if (!index) {
    index = termIndex(catalog);
    cached.set(catalog, index);
  }
  return text.split(index.pattern).map((text, i) => ({
    text,
    entry: i % 2 ? index.names.get(canonical(text)) || undefined : undefined,
  }));
}
