import { patchNotes } from '../guides/patchNotes.mjs';
import { patchTermSegments } from '../guides/patchTermLinks.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { runInThisContext } from 'node:vm';
import { build } from 'esbuild';
import { findGuides } from '../guides/catalog.mjs';
import { contextualKeywordId } from '../guides/wikiDiscovery.mjs';
import { wikiActiveEntries } from '../guides/reviewedActiveSkills.mjs';

// Load the same complete catalog that CraftGuides uses, including item source
// pages created at runtime. esbuild handles the same JSON imports as Vite.
const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('../guides/craftingDatabase.js', import.meta.url))],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  define: { 'import.meta.env.BASE_URL': '"/"' },
  write: false,
});
const catalog = { exports: {} };
runInThisContext('(function(module,exports){' + outputFiles[0].text + '})')(
  catalog,
  catalog.exports,
);
const { database, movedBossArticle } = catalog.exports;
const byId = new Map(database.map((entry) => [entry.id, entry]));

test('Wiki canonical IDs are unique and article references resolve without self links', () => {
  assert.equal(byId.size, database.length);
  for (const { id, related = [], relatedGuide } of database) {
    for (const target of [...related, relatedGuide]) {
      // Currency pages also keep resolved recipe objects in related.
      if (typeof target !== 'string') continue;
      assert.notEqual(target, id, `${id} links to itself`);
      assert(byId.has(target), `${id} points to missing article ${target}`);
    }
  }
});

test('Wiki search ranks shorthand and real mechanics queries above incidental matches', () => {
  const cases = {
    'codex-dot': ['DoT', 'D.O.T.', 'дот', 'урон с течением времени'],
    'ailment-bleed': ['bleed stacks', 'max bleed stack', 'bleeding sources', 'стаки кровотечения'],
    'ailment-ignite': ['ignite cap', 'max ignite stacks', 'стаки горения'],
    'ailment-poison': ['poison stacks', 'стаки яда'],
    'ailment-shock': ['shock stacks', 'стаки шока'],
    'bestiary-fortify': ['fortified stacks', 'лимит укрепления'],
    'riven-atlas': ['riven map atlas', 'rift atlas', 'riven passive tree', 'атлас ривенов'],
    'codex-c30_tw30c_atlas': ['atlas points', 'очки атласа'],
  };
  for (const [id, queries] of Object.entries(cases)) {
    for (const query of queries)
      assert.equal(findGuides(database, '', '', query)[0]?.id, id, query);
  }
  assert.equal(findGuides(database, 'mechanics', '', 'bleed stacks').length, 0);
});

test('both Patch 110 names resolve one existing card without changing its identity', () => {
  const labels = [
    ['blade_vortex', 'Blade Vortex', 'Circling Blades'],
    ['earthshatter', 'Earthshatter', 'Fissure Slam'],
    ['winter_orb', 'Winter Orb', 'Rime Orb'],
    ['spell_echo', 'Spell Echo', 'Twofold Cast'],
    ['volatile_dead', 'Volatile Dead', 'Ember Dead'],
    ['vicious_projectiles', 'Vicious Projectiles', 'Barbed Shots'],
    ['controlled_destruction', 'Controlled Destruction', 'Measured Ruin'],
    ['elemental_focus', 'Elemental Focus', 'Pure Elements'],
    ['concentrated', 'Concentrated Effect', 'Dense Force'],
    ['unique-facebreaker', 'Facebreaker', 'Bare Oath'],
  ];
  for (const [id, before, after] of labels) {
    const card = byId.get(id);
    assert.ok(card, id);
    for (const name of [before, after]) {
      assert.equal(findGuides(database, '', '', name)[0], card, name);
      assert.ok(card.searchAliases.includes(name), name);
    }
  }
  assert.equal(byId.get('unique-facebreaker').uniqueId, 'facebreaker');
});

test('related links connect exact glossary, damage, gem and Atlas IDs, not matching names', () => {
  function connected(a, b) {
    return byId.get(a)?.related?.includes(b) || byId.get(b)?.related?.includes(a);
  }
  for (const [a, b] of [
    ['ailment-bleed', 'rend'],
    ['ailment-bleed', 'damage-physical'],
    ['ailment-poison', 'deep_wounds'],
    ['ailment-shock', 'living_storm'],
    ['ailment-freeze', 'frostbreak'],
    ['riven-atlas', 'game-rift-lessons'],
    ['riven-atlas', 'codex-c30_tw30c_atlas'],
  ])
    assert(connected(a, b), `${a} and ${b}`);
  assert.equal(contextualKeywordId('poison', 'damage-poison'), 'ailment-poison');
  assert.equal(contextualKeywordId('poison', 'codex-dot'), 'ailment-poison');
  assert.equal(contextualKeywordId('poison', 'ailment-poison'), undefined);
  assert(byId.get('chaos').keywordAliases.includes('Chaos support'));
  assert(byId.get('riven-atlas').keywordAliases.includes('Atlas'));
  assert(!byId.get('ailment-bleed').keywordAliases?.includes('bleed stacks'));
});

test('Patch 115 rules are visible from the permanent Bleeding and Physical guides', () => {
  const bleed = byId.get('ailment-bleed');
  const physical = byId.get('damage-physical');
  assert.match(bleed.paragraphs[2].split('|')[0], /separate stack, up to 25 on one enemy/);
  assert.match(physical.paragraphs[1].split('|')[0], /each grant 10%.*Maim grants 20%.*not Bleed/);
  for (const page of [bleed, physical]) {
    assert.ok(page.related.includes('patch-115'));
    assert.equal(page.paragraphs.at(-1).split('|').length, 4);
  }
  assert.ok(physical.related.includes('maim'));
  assert.ok(findGuides(database, '', '', 'physical penetration').includes(physical));
  assert.equal(byId.get('ailment-poison').paragraphs.length, 2);
});

test('combat support tables agree with the linked offline support cards', () => {
  const table = byId.get('damage-physical').damageTables.find((group) => group.group === 'support');
  for (const id of ['maim', 'vicious_projectiles']) {
    const card = byId.get(id);
    const rows = table.rows.filter((row) => table.targets.get(row) === id);
    assert.deepEqual(rows, [[card.title, card.desc]], id);
  }
  assert.match(byId.get('maim').desc, /Penetrates 20% Physical Damage Reduction/);
  assert.equal(byId.get('vicious_projectiles').title, 'Barbed Shots');
});

test('Hotfix 102.1 links the four useful terms without linking incidental fixes', () => {
  const fixLines = patchNotes
    .find((note) => note.id === 'patch-102-hotfix-1')
    .sections.find(([heading]) => heading.startsWith('Fixes|'))[1];
  const targetsIn = (line) =>
    patchTermSegments(line, database).flatMap(({ entry }) => (entry ? [entry.id] : []));
  assert.deepEqual(targetsIn(fixLines[0].split('|')[0]), [
    'riven-atlas',
    'codex-c30_hints_riftmap_first_Steps_0_AltSub',
  ]);
  assert.deepEqual(targetsIn(fixLines[1].split('|')[0]), []);
  assert.deepEqual(targetsIn(fixLines[2].split('|')[0]), [
    'codex-d1_collection_view',
    'chase-reds',
  ]);
  assert.deepEqual(targetsIn('A collection of gear and the drop source.'), []);
  assert.equal(findGuides(database, '', '', 'The Collection')[0]?.id, 'codex-d1_collection_view');
  assert.equal(findGuides(database, '', '', 'Chase reds')[0]?.id, 'chase-reds');
});

test('only the exact verified Oathborn tooltip adds a per-Guardian drop rate', () => {
  const page = byId.get('unique-oathborn_stride_of_the_first_oath');
  const i = page.headings.findIndex((heading) => heading.startsWith('Drop chance'));
  assert.match(page.headings[i], /game tooltip/);
  assert.match(page.paragraphs[i], /1 in 200,000 Guardian kills.*RL 100+.*not per map/);
  assert.match(page.paragraphs[i], /1 из 200 000 убийств Стража/);
  assert.doesNotMatch(
    byId.get('unique-oathborn_the_mirror_oath').paragraphs.join(' '),
    /200,000 Guardian kills/,
  );
  assert.match(byId.get('oathborn').paragraphs.join(' '), /Stride of the First Oath.*1 in 200,000/);
});
test('drop cards distinguish unconfirmed Pinnacle chase odds, other rolls and event conditions', () => {
  const card = (id) => byId.get('unique-' + id).dropRoutes;
  const spark = card('u200_shard_of_the_fourth_spark');
  assert.deepEqual(
    spark.map((row) => row.label),
    ['Void Archon'],
  );
  assert.match(spark[0].conditions[0], /Rupture Level 170\+/);
  assert.match(spark[0].chance, /^Current chance not confirmed\|/);
  const oldMissing = card('chainbreaker');
  assert.ok(oldMissing.some((row) => row.chance));
  const stone = card('u200_oathstone_of_the_nameless_king_chain_reaction_iron_resolve');
  assert.equal(stone[0].label, 'Riven Lord');
  assert.match(stone[0].conditions[0], /150\+/);
  assert.match(stone[0].chance, /39,450/);
  assert.match(card('pinnacle_void_crown')[0].conditions[0], /170–199/);
  assert.match(card('pinnacle_void_crown')[0].unit, /exclusive reward roll/);
  assert.ok(
    card('u200_the_last_square').some((row) =>
      row.conditions?.some((part) => part.startsWith('Wave chest')),
    ),
  );
  assert.ok(
    card('community_sleepy_cats_coil').some((row) =>
      row.conditions?.some((part) => part.startsWith('Jackpot')),
    ),
  );
  assert.match(card('oathborn_stride_of_the_first_oath')[0].chance, /200,000/);
  assert.doesNotMatch(card('oathborn_heart_of_the_rupture')[0].chance, /200,000/);
});
test('Offline Pinnacle cards and search combine source rules with Patch 113 odds', () => {
  const page = byId.get('codex-c30_Steps_16_Text');
  assert.match(page.paragraphs[0], /RL 160.*Patch 113 notes.*15%.*divisible by 5/);
  assert.doesNotMatch(page.paragraphs[0], /Catacomb/);
  assert.match(page.paragraphs[4], /Patch 104.*Catacomb Guardians at RL 160/);
  assert.match(page.paragraphs[1], /RL 170.*3 fragments/);
  assert.match(page.paragraphs[3], /Twin Guardians.*unconfirmed/);
  assert.deepEqual(
    page.damageTables[1].rows.map(([name]) => name),
    ['Oathbreaker', 'Oathbreak Purse', 'Pinnacle Spoils', 'Regicide'],
  );
  assert.equal(page.damageTables[0].rows.length, 4);
  assert.equal(findGuides(database, '', '', 'Pinnacle Fragments')[0].id, page.id);
  assert.doesNotMatch(
    byId.get('game-rift-lessons').notes.flat().join(' '),
    /RL 140 · Pinnacle|Guardians from 140/,
  );
  assert.equal(database.filter((a) => a.pinnacle?.from === 160).length, 4);
});
test('Pinnacle unique rewards identify the mode and require Summit for Uber', () => {
  const routes = byId.get('unique-pinnacle_void_crown').dropRoutes;
  assert.match(routes[0].conditions.join(' '), /Normal Pinnacle/);
  assert.match(routes[1].conditions.join(' '), /Uber Pinnacle.*clear RT 100/);
  assert.match(routes[1].chance, /^60%/);
});

test('Bosses exposes distinct encounter groups and canonically links all four Pinnacles', () => {
  const bossPages = findGuides(database, 'bosses', '', '');
  assert.deepEqual([...new Set(bossPages.map((page) => page.group))].sort(), [
    'gateBosses',
    'guardians',
    'pinnacleBosses',
    'rivenLords',
  ]);
  const pinnacle = findGuides(database, 'bosses', 'pinnacleBosses', 'The Pinnacle')[0];
  assert.equal(pinnacle.id, 'codex-c30_Steps_16_Text');
  assert.equal(movedBossArticle('codex', 'codex-c30_Steps_21_Text'), pinnacle);
  assert.equal(movedBossArticle('codex', pinnacle.id), pinnacle);
  assert.equal(movedBossArticle('codex', 'boss-drops'), undefined);
  const individual = bossPages.filter((page) => page.pinnacle);
  assert.equal(individual.length, 4);
  for (const page of individual) {
    assert.equal(page.relatedGuide, pinnacle.id);
    assert.equal(movedBossArticle('loot', page.id), page);
    assert.ok(pinnacle.related.includes(page.id), page.id);
    assert.equal(
      findGuides(database, 'bosses', 'pinnacleBosses', page.pinnacle.fragment)[0]?.id,
      page.id,
    );
  }
  const gate = findGuides(database, 'bosses', 'gateBosses', 'Oath-Eater')[0];
  assert.equal(gate.id, 'gate-bosses');
  const table = gate.damageTables[0];
  assert.equal(table.rows.length, 8);
  assert.ok([...table.targets.values()].every((id) => byId.get(id)?.category === 'bestiary'));
  const milestones = gate.damageTables.find(({ group }) => group === 'gateMilestones');
  assert.match(milestones.title, /Patch 104/);
  assert.deepEqual(
    milestones.rows.map((row) => row.map((cell) => cell.split('|')[0])),
    [
      ['Gate 30', "Elysia's Dragonling egg", 'Defeat Elysia'],
      ['Gate 50', 'First Core Sigil', 'First kill of the Gate Guardian'],
    ],
  );
  assert.equal(findGuides(database, 'bosses', 'gateBosses', 'first core sigil')[0], gate);
});

test('The Pinnacle uses linked unique rows with mode, requirement and chance', () => {
  const page = byId.get('codex-c30_Steps_16_Text');
  const table = page.damageTables.find(({ group }) => group === 'uniqueItems');
  assert.ok(table.rows.length > 10);
  const rowsFor = (id) => table.rows.filter((row) => table.targets.get(row) === 'unique-' + id);
  const [normal, uber] = rowsFor('pinnacle_void_crown');
  assert.match(normal[2], /Normal Pinnacle/);
  assert.match(uber[2], /Uber Pinnacle.*clear RT 100/);
  assert.match(uber[3], /60%.*exclusive reward roll/);
  const [shard] = rowsFor('u200_shard_of_the_fourth_spark');
  assert.match(shard[1], /Void Archon/);
  assert.match(shard[3], /Current chance not confirmed.*Separate Pinnacle chase roll/);
  assert.equal(rowsFor('oathborn_stride_of_the_first_oath').length, 0);
  assert.ok([...table.targets.values()].every((id) => byId.get(id)?.uniqueId));
});

test('Riven Lords show exact variant rows and a separate Primal pool roll', () => {
  const page = findGuides(database, 'bosses', 'rivenLords', 'Riven Lords')[0];
  const table = page.damageTables[0];
  assert.equal(table.rows.length, 25);
  assert.equal(table.targets.size, 25);
  assert.ok(table.rows.every((row) => row[1].startsWith('Rupture Level 150+|')));
  assert.ok(table.rows.every((row) => byId.get(table.targets.get(row))?.uniqueId));
  assert.equal(table.rows.filter((row) => row[0].startsWith('The Split Aspect')).length, 7);
  assert.equal(
    table.rows.filter((row) => row[0].startsWith('Oathstone of the Nameless King')).length,
    15,
  );
  assert.match(table.rows.find((row) => row[0] === 'The Oath Unspoken')[2], /1 in 1,410/);
  assert.match(
    page.paragraphs[0],
    /8% chance to roll the Primal pool.*not the chance of any individual item/,
  );
  assert.ok(!table.rows.some((row) => row[2].includes('8%')));
});

test('Patch 114 and the permanent Riven Lord guide link both ways', () => {
  const page = findGuides(database, 'bosses', 'rivenLords', 'Riven Lords')[0];
  const note = patchNotes.find(({ id }) => id === 'patch-114');
  const mentions = note.sections.flatMap(([, lines]) =>
    lines.filter((line) => /Riven Lords?/.test(line)),
  );
  assert.equal(mentions.length, 2);
  for (const mention of mentions) {
    const locales = mention.split('|');
    assert.equal(locales.length, 4);
    for (const line of locales) {
      assert.equal(
        patchTermSegments(line, database).filter(({ entry }) => entry?.id === page.id).length,
        1,
      );
    }
  }
  const callout = page.notes.find(([heading]) => heading.startsWith('Riven Lord fights'));
  assert.equal(callout[0].split('|').length, 4);
  assert.equal(callout[1].split('|').length, 4);
  assert.match(callout[1].split('|')[0], /2 minutes.*90 seconds.*progress bar.*full clear/);
  assert.ok(page.related.includes(note.id));
});

test('Rot is a contextual Herald burst keyword, not a global alias', () => {
  assert.equal(contextualKeywordId('rot', 'herald_of_rot'), 'codex-c30_herald_bursts');
  assert.equal(contextualKeywordId('rot', 'sentence_of_rot'), undefined);
});

test('Shock glossary distinguishes the stack limit from each additional Shock’s effect', () => {
  const support = byId.get('ailment-shock').paragraphs[1];
  const [english, russian] = support.split('|');
  assert.match(english, /up to three Shocks/);
  assert.match(
    english,
    /strongest counts in full; each additional Shock contributes 25% of its own effect/,
  );
  assert.match(russian, /до трёх шоков/);
  assert.match(
    russian,
    /Сильнейший учитывается полностью, каждый следующий даёт 25% своего эффекта/,
  );
});

test('Resistance guide gives the Patch 113 full penalty and raw cap in both languages', () => {
  const page = byId.get('stat-Resist');
  const penalty = page.paragraphs.at(-1);
  assert.deepEqual(page.penaltyRows, [
    ['1–10', '0', '75%'],
    ['11–21', '−10', '85%'],
    ['22–32', '−20', '95%'],
    ['33–43', '−30', '105%'],
    ['44–54', '−40', '115%'],
    ['55+', '−55', '130%'],
  ]);
  assert.match(penalty.split('|')[0], /RL 55, Patch 113.*55-point penalty.*130%.*75%/);
  assert.match(penalty.split('|')[1], /С RL 55 по патчу 113.*55 пунктов.*75%.*130%/);
  assert.ok(page.related.includes('patch-113'));
});

test('offline support cards include reviewed 113 data without a game install', () => {
  for (const [id, name] of [
    ['homeward', 'Homeward'],
    ['oathkin', 'Oathkin'],
    ['pierce', 'Pierce'],
    ['affliction_support', 'Affliction'],
    ['melee_splash', 'Melee Splash'],
  ]) {
    const card = byId.get(id);
    assert.equal(card.group, 'support');
    assert.match(card.supportSourceLabel, /Patch 113/);
    assert.equal(findGuides(database, 'gems', 'support', name)[0]?.id, id);
  }
  assert.equal(byId.get('homeward').stats.GemwrightRL, 12);
  assert.match(byId.get('homeward').desc, /one return hit per cast for 35%/);
  assert.equal(byId.get('oathkin').stats.GemwrightRL, undefined);
  assert.ok(byId.get('oathkin').stats.ExcludeTags.includes('Totem'));
  assert.ok(byId.get('pierce').tags.includes('Slam'));
  assert.match(byId.get('pierce').desc, /5% more/);
  assert.doesNotMatch(byId.get('melee_splash').desc, /10% less/);
  assert.match(byId.get('affliction_support').desc, /Unholy Void/);
  assert.ok(byId.get('affliction_support').stats.ExcludeTags.includes('Aura'));
  for (const [patch, id] of [
    [112, 'oathkin'],
    [113, 'homeward'],
  ]) {
    const section = patchNotes.find((note) => note.patch === patch);
    assert.ok(
      section.sections
        .flat(2)
        .some((line) =>
          patchTermSegments(line.split('|')[0], database).some(
            (segment) => segment.entry?.id === id,
          ),
        ),
    );
  }
});

test('offline Orbit uses the Patch 114 cast rule and preserves eligibility', () => {
  const orbit = byId.get('orbit');
  assert.match(orbit.supportSourceLabel, /Patch 114/);
  assert.match(orbit.desc, /One cast circles at a time.*Recasting sends the oldest off/);
  assert.match(orbit.desc, /Rime Orb/);
  assert.doesNotMatch(orbit.desc, /Up to 24|Winter Orb/);
  assert.deepEqual(orbit.tags, ['Projectile']);
  assert.deepEqual(orbit.stats.ExcludeTags, [
    'Channelling',
    'Minion',
    'Totem',
    'Movement',
    'Melee',
  ]);
});

test('accepted installed support catalog stays authoritative', async () => {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL('../guides/reviewedSupports.mjs', import.meta.url))],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
  });
  const module = { exports: {} };
  runInThisContext('(function(module,exports){' + outputFiles[0].text + '})')(
    module,
    module.exports,
  );
  const old = [{ id: 'pierce', desc: 'installed 112' }];
  const current = [{ id: 'homeward', desc: 'installed 113' }];
  assert.deepEqual(
    module.exports.wikiSupportEntries(old, 112).map(({ id, desc }) => [id, desc]),
    [['pierce', 'installed 112']],
  );
  assert.equal(module.exports.wikiSupportEntries(current, 113)[0].desc, 'installed 113');
  const orbit = { id: 'orbit', desc: 'installed 115 Orbit', tags: ['Changed'] };
  const [installed] = module.exports.wikiSupportEntries([orbit], 115);
  assert.equal(installed.desc, orbit.desc);
  assert.deepEqual(installed.tags, orbit.tags);
  assert.match(installed.supportSourceLabel, /Build 115/);
});

test('offline Golems and Rending Slam show the reviewed 114 descriptions without replacing stats', () => {
  for (const kind of ['bone', 'flame', 'ice', 'storm', 'venom']) {
    const card = byId.get('summon_' + kind + '_golem');
    const [en, ru, zh, ko] = card.desc.split('|');
    assert.match(en, /one of each kind/);
    assert.match(en, /same kind grant only one blessing/);
    assert.match(ru, /по одному голему каждого вида/);
    assert.match(zh, /每种/);
    assert.match(ko, /종류마다/);
    assert.match(card.descriptionSourceLabel, /Patch 114/);
  }
  assert.match(byId.get('summon_venom_golem').desc, /up to 2% more damage/);
  assert.doesNotMatch(byId.get('summon_venom_golem').desc, /7[.,]5%/);
  const slam = byId.get('rending_slam');
  assert.match(slam.desc, /Adds 3.5% of maximum Life to base damage/);
  assert.match(slam.descriptionSourceLabel, /Patch 114/);
  const stats = { Effectiveness: 8 };
  const existing = [{ id: 'rending_slam', desc: 'installed value', stats }];
  const untouched = { id: 'another_gem', desc: 'baseline' };
  const [patched, unaffected] = wikiActiveEntries([...existing, untouched]);
  assert.equal(patched.stats, stats);
  assert.equal(unaffected, untouched);
  assert.equal(wikiActiveEntries(existing, 112), existing);
  assert.equal(wikiActiveEntries(existing, 115), existing);
});

test('Golem rings overview points to the Venom card and separates verified wording', () => {
  const overview = byId.get('codex-c30_faq_golems');
  assert.ok(overview.related.includes('summon_venom_golem'));
  assert.ok(overview.related.includes('codex-c30_minion_limit'));
  const [label, blessing] = overview.notes[0];
  const [en, ru, zh, ko] = blessing.split('|');
  assert.match(label, /build 114/);
  assert.match(en, /up to 2% more damage.*up to \+20% Poison chance/);
  assert.match(ru, /до 2% больше урона.*до \+20%/);
  assert.match(zh, /2%.*20/);
  assert.match(ko, /2%.*20%p/);
  const summary = overview.notes[1][1];
  assert.doesNotMatch(summary, /7[.,]5%/);
  assert.match(summary, /12\.5%.*31%.*15%/);
  assert.ok(findGuides(database, 'codex', '', 'Golem rings').some((row) => row.id === overview.id));
});

test('Deep Quench documents the Patch 114 exception for grown Riven values', () => {
  const quench = byId.get('forge_quench');
  assert.match(quench.outcome, /Patch 114, Riven-tier lines keep their grown values/);
  assert.match(quench.outcome, /Крафтовые моды остаются/);
  assert.equal(quench.outcome.split('|').length, 4);
});

test('Ninth Bell preserves its Blood Regent route without stale effective odds', () => {
  const name = 'Sentence of the Ninth Bell';
  const page = byId.get('unique-u200_sentence_of_the_ninth_bell');
  const route = page.dropRoutes.find(({ label }) => label === 'Blood Regent');
  assert.match(route.conditions.join(' '), /Rupture Level 170\+/);
  assert.match(route.chance, /Current chance not confirmed/);
  assert.doesNotMatch(page.paragraphs.join(' '), /1[,.]?420/);
  const catalogPage = byId.get('drop-catalog-Unique');
  const target = catalogPage.rows.find((row) => row[0].includes(name));
  assert.match(target[3], /Current chance not confirmed/);
  const boss = database.find(
    (entry) => entry.group === 'pinnacleBosses' && entry.aliases?.includes('Blood Regent'),
  );
  const bossRow = boss.rows.find((row) => row[0].includes(name));
  assert.match(bossRow[3], /Current chance not confirmed/);
});

test('Patch 114 links Raise Zombie in each language without changing its corpse wording', () => {
  const skill = byId.get('summon_zombie');
  assert.match(skill.desc, /gem level 20.*corpses/);
  const note = patchNotes.find(({ id }) => id === 'patch-114');
  const mention = note.sections
    .flatMap(([, lines]) => lines)
    .find((line) => line.startsWith('Raise Zombie'));
  assert.equal(mention.split('|').length, 4);
  for (const line of mention.split('|')) {
    assert.equal(
      patchTermSegments(line, database).filter(({ entry }) => entry?.id === skill.id).length,
      1,
    );
  }
});
