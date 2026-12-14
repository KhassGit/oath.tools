import { extraGearRecipes, extraTransition } from './extraGear.mjs';
import { uniqueOps, uniqueTransition } from './uniqueTransition.mjs';
import { fits } from './cubeCraft.mjs';
import { rareLineCount } from './idolRoute.mjs';
export const gearOps = new Set([
  'Bind',
  'RerollUnique',
  'RemoveCrafted',
  'Ascend',
  'RerollValues',
  'EchoAdd',
  'EchoRemove',
  'EchoReroll',
  'EchoUpgrade',
  'AddAffix',
  'UpgradeMod',
  'Temper',
  'RemoveMod',
  'RerollMod',
  'ReplaceMod',
  'RerollTiers',
  'KeepPrefixes',
  'KeepSuffixes',
  'AddSocket',
  'Hone',
  'Forgeheart',
  'Oathshard',
  'RuneHold',
  'Unswear',
  'Reforge',
  'Imbue',
]);
export const cubeOps = new Set(
  [...extraGearRecipes, ...uniqueOps].concat([
    'Socket Boring',
    'Oathmark',
    'Blank Slate',
    'Idol Mending',
    'Idol Filling',
    'Idol Tempering',
    'Dwarven Mending',
    'Dwarven Carving',
    'Idol Turning',
    'Awakening',
    'Restring',
    'Family Imbuing',
    'Family Reforge',
    'Family Infusing',
  ]),
);
export function freshItem(base) {
  return {
    base,
    rarity: 'Rare',
    level: 84,
    potential: 40,
    quality: 0,
    grade: 50,
    sockets: 0,
    rows: [],
    spent: {},
    steps: [],
    destroyed: false,
    sealed: false,
  };
}
export function availableMods(data, item) {
  const base = data.bases.find((b) => b.id === item.base);
  return base
    ? data.mods
        .filter((m) => fits(m, base))
        .map((m) => ({
          ...m,
          tiers: Object.fromEntries(Object.entries(m.tiers).filter(([, t]) => t[4] <= item.level)),
        }))
        .filter((m) => Object.keys(m.tiers).length)
    : [];
}
function range(lo, hi, rng) {
  const scale = 10 ** Math.max(...[lo, hi].map((x) => (String(x).split('.')[1] || '').length));
  return (
    (Math.round(lo * scale) +
      Math.floor(rng() * (Math.round(hi * scale) - Math.round(lo * scale) + 1))) /
    scale
  );
}
function pick(entries, weight, rng) {
  let n = rng() * entries.reduce((s, x) => s + weight(x), 0);
  for (const x of entries) {
    n -= weight(x);
    if (n < 0) return x;
  }
  return entries.at(-1);
}
function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}
export function craftStep(input, recipe, base, mods, selection = {}, rng = Math.random) {
  const item = {
    ...input,
    rows: input.rows.map((m) => ({ ...m })),
    spent: { ...input.spent },
    steps: [...input.steps],
  };
  const forge = recipe.category === 'forge',
    op = forge ? recipe.kind : recipe.recipe,
    id = recipe.id;
  requireThat(!item.sealed && !item.destroyed, 'Item is sealed or destroyed');
  const costs = forge ? Object.fromEntries(recipe.costs) : {};
  const fee = forge ? recipe.potential || [0, 0] : [0, 0];
  requireThat(item.potential >= fee[0], 'Insufficient Forge Potential');
  const rare = item.rarity === 'Rare',
    magic = item.rarity === 'Magic',
    gear = !['Idol', 'DwarvenRune'].includes(base.slot);
  const socketable = base.tags.some((t) => ['Weapon', 'Chest', 'Helm', 'Shield'].includes(t));
  const selected = item.rows.find((r) => r.id === selection.mod);
  const line = () => {
    requireThat(selected, 'Choose an existing modifier');
    return selected;
  };
  const rolled = (m, t) => {
    const a = m.tiers[t];
    return { ...m, tier: Number(t), roll: range(a[0], a[1], rng), roll2: range(a[2], a[3], rng) };
  };
  const drawableTiers = (m, maxTier = Infinity) =>
    Object.entries(m.tiers).filter(
      ([rank, tier]) => Number(rank) > 0 && Number(rank) <= maxTier && tier[5] > 0,
    );
  function drawTier(m, maxTier) {
    return pick(drawableTiers(m, maxTier), (x) => x[1][5], rng)?.[0];
  }
  function add(pool, crafted = false, maxTier) {
    const limit = item.rarity === 'Magic' ? 1 : 3;
    const valid = pool.filter(
      (m) =>
        (maxTier === undefined
          ? Object.keys(m.tiers).some((t) => Number(t) > 0)
          : m.weight > 0 && drawableTiers(m, maxTier).length > 0) &&
        !item.rows.some((r) => r.group === m.group) &&
        item.rows.filter((r) => r.side === m.side).length < limit,
    );
    requireThat(
      valid.length,
      maxTier === undefined
        ? 'No compatible open affix'
        : 'No same-or-better tier replacement in this sandbox',
    );
    const m = pick(valid, (m) => m.weight, rng);
    const row = rolled(m, drawTier(m, maxTier));
    row.crafted = crafted;
    item.rows.push(row);
  }
  const replace = (old, next) =>
    item.rows.splice(item.rows.indexOf(old), 1, { ...next, crafted: old.crafted });
  function reroll(keep = [], family) {
    item.rows = keep;
    const total = item.rarity === 'Magic' ? (rng() < 0.5 ? 1 : 2) : rareLineCount(item.level, rng);
    if (family) add(mods.filter((m) => m.families.includes(family)));
    while (item.rows.length < total) {
      try {
        add(mods);
      } catch {
        break;
      }
    }
  }
  if (!forge) {
    if (op.startsWith('Idol ') || op === 'Restring')
      requireThat(base.slot === 'Idol', 'Choose an idol base');
    if (op === 'Dwarven Mending') requireThat(base.slot === 'DwarvenRune', 'Choose a Dwarven Rune');
    if (['Family Reforge', 'Family Imbuing'].includes(op)) requireThat(gear, 'Choose equipment');
  }
  if (
    forge &&
    [
      'RemoveCrafted',
      'Ascend',
      'RerollValues',
      'EchoAdd',
      'EchoRemove',
      'EchoReroll',
      'EchoUpgrade',
      'AddAffix',
      'UpgradeMod',
      'Temper',
      'RemoveMod',
      'RerollMod',
      'ReplaceMod',
      'RerollTiers',
      'KeepPrefixes',
      'KeepSuffixes',
      'Reforge',
    ].includes(op)
  )
    requireThat((magic || rare) && gear, 'Requires magic or rare equipment');
  if (uniqueOps.has(op))
    uniqueTransition(item, recipe, base, mods, selection, rng, range, costs, requireThat);
  else if (extraGearRecipes.includes(op))
    extraTransition({
      item,
      recipe,
      base,
      mods,
      selection,
      costs,
      requireThat,
      range,
      rng,
      rolled,
      pick,
      add,
      reroll,
    });
  else
    switch (op) {
      case 'AddAffix':
        requireThat(!item.rows.some((m) => m.crafted), 'Item already has a crafted modifier');
        add(
          mods.filter((m) => recipe.affixes.includes(m.id)),
          true,
        );
        break;
      case 'UpgradeMod':
      case 'Temper': {
        const old = op === 'Temper' ? item.rows.find((m) => m.crafted) : line();
        requireThat(old, 'No crafted modifier');
        const t = old.tier - 1;
        requireThat(
          id === 'forge_rivenstone'
            ? old.tier === 1
            : t >=
                (['forge_sky_anneal', 'forge_sky_temper', 'forge_gloom_anneal'].includes(id)
                  ? 1
                  : 2),
          'Tier cannot be upgraded by this recipe',
        );
        requireThat(old.tiers[t], 'Tier unavailable');
        if (id === 'forge_gloom_anneal' && t === 1)
          requireThat(selection.rl >= 160, 'Requires RL 160');
        replace(old, rolled(old, t));
        break;
      }
      case 'RemoveCrafted': {
        const i = item.rows.findIndex((r) => r.crafted);
        requireThat(i >= 0, 'No crafted affix');
        item.rows.splice(i, 1);
        break;
      }
      case 'Ascend':
        requireThat(magic, 'Requires a magic item');
        item.rarity = 'Rare';
        add(mods);
        break;
      case 'RerollValues':
        requireThat(item.rows.length, 'Requires modifiers');
        item.rows = item.rows.map((m) => ({ ...rolled(m, m.tier), crafted: m.crafted }));
        break;
      case 'EchoAdd': {
        const m = mods.find((m) => m.id === selection.target);
        requireThat(m, 'Choose the desired affix under target odds');
        add([m]);
        const t = Math.max(...Object.keys(m.tiers).map(Number));
        item.rows[item.rows.length - 1] = rolled(m, t);
        costs['Echo · ' + m.label] = 1;
        break;
      }
      case 'EchoUpgrade': {
        const old = line(),
          tier = old.tier - 1;
        requireThat(tier >= 2 && old.tiers[tier], 'Tier cannot be upgraded');
        costs['Echo · ' + old.label] = 1;
        if (tier <= 3) costs['Land material'] = 1;
        replace(old, rolled(old, tier));
        break;
      }
      case 'EchoRemove':
      case 'RemoveMod':
        item.rows.splice(item.rows.indexOf(line()), 1);
        break;
      case 'EchoReroll':
      case 'RerollMod':
        replace(line(), rolled(line(), line().tier));
        break;
      case 'ReplaceMod':
      case 'Idol Mending':
      case 'Dwarven Mending': {
        if (!forge) requireThat(rare && item.rows.length, 'Requires a rare item with modifiers');
        const old = forge ? line() : item.rows.reduce((a, b) => (a.tier > b.tier ? a : b));
        item.rows.splice(item.rows.indexOf(old), 1);
        // Patch 114 excludes a downgrade for Idol Mending only. Keep the
        // complete affix definition on the rolled line for later steps.
        add(
          mods.filter((m) => m.side === old.side && m.id !== old.id),
          false,
          op === 'Idol Mending' ? old.tier : undefined,
        );
        break;
      }
      case 'RerollTiers':
      case 'Idol Tempering':
        requireThat((rare || magic) && item.rows.length, 'Requires an item with modifiers');
        item.rows = item.rows.map((m) =>
          m.crafted || (forge && op === 'RerollTiers' && m.tier === 0) ? m : rolled(m, drawTier(m)),
        );
        break;
      case 'KeepPrefixes':
      case 'KeepSuffixes':
      case 'Reforge':
      case 'Family Reforge':
        if (op === 'Family Reforge') requireThat(rare, 'Requires a rare item');
        reroll(
          item.rows.filter(
            (m) => m.side === { KeepPrefixes: 'Prefix', KeepSuffixes: 'Suffix' }[op],
          ),
          op === 'Family Reforge' ? selection.family : null,
        );
        break;
      case 'Imbue':
      case 'Family Imbuing':
        requireThat(item.rarity === 'Normal', 'Requires normal rarity');
        item.rarity = 'Magic';
        reroll([], op === 'Family Imbuing' ? selection.family : null);
        break;
      case 'Restring':
        requireThat(magic, 'Requires a magic idol');
        reroll();
        break;
      case 'Awakening':
        requireThat(magic, 'Requires a magic idol');
        item.rarity = 'Rare';
        reroll([...item.rows]);
        break;
      case 'Dwarven Carving':
        requireThat(
          base.slot === 'DwarvenRune' && (magic || item.rarity === 'Normal'),
          'Requires a normal or magic Dwarven Rune',
        );
        item.rarity = magic ? 'Rare' : 'Magic';
        costs.core_ember = magic ? 10 : 4;
        reroll();
        break;
      case 'Idol Filling':
        requireThat(rare, 'Requires a rare idol');
        add(mods);
        break;
      case 'Family Infusing':
        requireThat(magic && item.rows.length === 1, 'Requires a one-line magic idol');
        add(mods.filter((m) => m.families.includes(selection.family)));
        break;
      case 'AddSocket':
      case 'Socket Boring':
      case 'Oathmark':
      case 'Oathshard': {
        requireThat(
          socketable && (magic || rare),
          'Requires a magic or rare weapon, chest, helmet or shield',
        );
        const extra = ['Oathmark', 'Oathshard'].includes(op);
        if (op === 'Oathmark') requireThat(rare, 'Requires a rare item');
        requireThat(item.sockets < (magic ? 2 : 1) + (extra ? 1 : 0), 'Socket limit reached');
        item.sockets++;
        break;
      }
      case 'Hone': {
        const weapon = base.tags.includes('Weapon'),
          armour = base.tags.some((t) =>
            ['Helm', 'Chest', 'Gloves', 'Boots', 'Shield'].includes(t),
          );
        requireThat(weapon || armour, 'Requires weapon or armour');
        if (id.endsWith('_whet')) requireThat(weapon, 'Requires a weapon');
        if (id.endsWith('_rivet')) requireThat(armour, 'Requires armour');
        const sky = id === 'forge_hone_ember',
          steel = id === 'forge_hone_steel',
          cap = id === 'forge_hone_glyph' ? 10 : 20;
        requireThat(
          sky ? item.quality >= 20 : item.quality < cap && (!steel || item.quality >= 10),
          'Quality outside recipe range',
        );
        if (sky) costs.core_ember = 3 * (item.quality - 19);
        const step = id.includes('quality81')
          ? { Normal: 5, Magic: 2, Rare: 1, Unique: 1 }[item.rarity]
          : 1;
        item.quality = sky ? item.quality + 1 : Math.min(cap, item.quality + step);
        break;
      }
      case 'RuneHold':
        requireThat(
          rare && ['Ring', 'Belt', 'Boots'].includes(base.slot) && !item.runeHold,
          'Requires rare ring, belt or boots without Dwarven socket',
        );
        item.runeHold = true;
        break;
      case 'Forgeheart':
        requireThat(magic || rare, 'Requires magic or rare');
        item.potential += Math.floor(item.potential / 4);
        break;
      case 'Unswear':
        requireThat(rare || item.rarity === 'Unique', 'Requires rare or unique');
        if (rng() < 0.05) item.destroyed = true;
        else item.sealed = true;
        break;
      case 'Blank Slate':
        requireThat((rare || magic) && socketable, 'Requires magic or rare socketable equipment');
        item.rows = [];
        item.rarity = 'Normal';
        break;
      case 'Idol Turning': {
        const pair = {
          idol_chisel: 'idol_ingot',
          idol_ingot: 'idol_chisel',
          idol_pick: 'idol_seam',
          idol_seam: 'idol_pick',
          idol_pillar: 'idol_tunnel',
          idol_tunnel: 'idol_pillar',
        };
        requireThat((magic || rare) && pair[item.base], 'Requires a rotatable magic or rare idol');
        item.base = pair[item.base];
        break;
      }
      default:
        throw new Error('Recipe has no verified item transition');
    }
  if (!forge) {
    for (const [mat, n] of Object.entries(recipe.materialCosts || {})) costs[mat] = n;
  }
  const used = Math.min(item.potential, range(fee[0], fee[1], rng));
  item.potential -= used;
  for (const [mat, n] of Object.entries(costs)) item.spent[mat] = (item.spent[mat] || 0) + n;
  item.steps.push({ name: recipe.recipe, costs, potential: used });
  return item;
}
