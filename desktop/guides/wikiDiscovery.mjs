// Reviewed search shorthand and article relationships, separate from patch notes.
// Search-only phrases must not create accidental inline links in other articles.
const discovery = {
  // The official b109/b110 archives keep the same IDs for these labels.
  // Search both spellings while the loaded catalog determines the card title.
  blade_vortex: { search: ['Blade Vortex', 'Circling Blades'] },
  earthshatter: { search: ['Earthshatter', 'Fissure Slam'] },
  winter_orb: { search: ['Winter Orb', 'Rime Orb'] },
  spell_echo: { search: ['Spell Echo', 'Twofold Cast'] },
  volatile_dead: { search: ['Volatile Dead', 'Ember Dead'] },
  vicious_projectiles: { search: ['Vicious Projectiles', 'Barbed Shots'] },
  controlled_destruction: { search: ['Controlled Destruction', 'Measured Ruin'] },
  elemental_focus: { search: ['Elemental Focus', 'Pure Elements'] },
  concentrated: { search: ['Concentrated Effect', 'Dense Force'] },
  'unique-facebreaker': { search: ['Facebreaker', 'Bare Oath'] },
  'codex-dot': {
    search: ['DoT', 'D.O.T.', 'damage overtime', 'дот', 'урон с течением времени'],
    links: ['ailment-bleed', 'ailment-ignite', 'ailment-poison', 'damage-types-overview'],
  },
  'ailment-bleed': {
    search: [
      'bleed stacks',
      'bleeding stacks',
      'max bleed stack',
      'bleed stack cap',
      'bleeding sources',
      'стаки кровотечения',
      'макс стаки кровотечения',
    ],
    links: ['rend', 'patch-115'],
  },
  'ailment-poison': {
    search: ['poison stacks', 'poison stacking', 'стаки отравления', 'стаки яда'],
    links: ['deep_wounds', 'viper_fang'],
  },
  'ailment-ignite': {
    search: [
      'ignite cap',
      'ignite stacks',
      'max ignite stacks',
      'ignite stacking',
      'стаки горения',
      'стаки поджога',
    ],
    links: ['contagion_flame'],
  },
  'ailment-shock': {
    search: ['shock stacks', 'shock cap', 'max shock stacks', 'shock stacking', 'стаки шока'],
    links: ['living_storm'],
  },
  'ailment-chill': {
    search: ['chill effect', 'эффект охлаждения', 'сила охлаждения'],
    links: ['frost_nova', 'stormfrost_support', 'ailment-freeze'],
  },
  'ailment-freeze': {
    search: [
      'freeze buildup',
      'freeze bar',
      'brittle window',
      'шкала заморозки',
      'накопление заморозки',
    ],
    links: ['stormfrost_support', 'frostbreak'],
  },
  'bestiary-fortify': {
    search: [
      'fortify stacks',
      'fortified stacks',
      'fortify cap',
      'стаки укрепления',
      'лимит укрепления',
    ],
  },
  'riven-atlas': {
    search: [
      'rift atlas',
      'riven map atlas',
      'riven passive tree',
      'riven atlas passive tree',
      'atlas passives',
      'атлас ривенов',
      'атлас рифтов',
      'дерево атласа',
    ],
    terms: ['Atlas', 'rift atlas', 'атлас'],
    links: ['game-rift-lessons'],
  },
  'codex-c30_tw30c_atlas': {
    search: ['atlas points', 'riven atlas points', 'очки атласа'],
  },
  'codex-c30_hints_riftmap_first_Steps_0_AltSub': {
    search: ['Rupture Map', 'rift map', 'карта разломов'],
    links: ['riven-atlas'],
  },
  'codex-d1_collection_view': {
    search: ['The Collection', 'Collection tab', 'вкладка коллекции'],
    links: ['chase-reds'],
  },
  'damage-physical': {
    search: [
      'Physical penetration',
      'physical damage reduction penetration',
      'пробитие физического урона',
    ],
    links: ['maim', 'patch-115'],
  },
  'damage-chaos': {
    links: ['chaos'],
  },
  chaos: {
    terms: ['Chaos support'],
  },
};

export function applyWikiDiscovery(entries) {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  for (const [id, config] of Object.entries(discovery)) {
    const entry = byId.get(id);
    if (!entry) continue;
    if (config.search)
      entry.searchAliases = [...new Set([...(entry.searchAliases || []), ...config.search])];
    if (config.links) entry.related = [...new Set([...(entry.related || []), ...config.links])];
    if (config.terms) entry.keywordAliases = config.terms;
  }
}

// When the article is the type of damage itself, the bare shared word can
// point at its distinct status-effect article rather than back at itself.
export function contextualKeywordId(word, articleId) {
  if (word === 'rot' && articleId === 'herald_of_rot') return 'codex-c30_herald_bursts';
  if (
    word === 'poison' &&
    ['codex-dot', 'codex-c30_Steps_22_Text', 'damage-poison'].includes(articleId)
  )
    return 'ailment-poison';
}
