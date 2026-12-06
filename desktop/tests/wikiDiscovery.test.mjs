import { patchNotes } from '../guides/patchNotes.mjs';
import { patchTermSegments } from '../guides/patchTermLinks.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { runInThisContext } from 'node:vm';
import { build } from 'esbuild';
import { findGuides } from '../guides/catalog.mjs';
import { contextualKeywordId } from '../guides/wikiDiscovery.mjs';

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
const { database } = catalog.exports;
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
test('Patch 104 drop cards separate exact boss rolls, Oathborn, and event conditions', () => {
  const card = (id) => byId.get('unique-' + id).dropRoutes;
  const spark = card('u200_shard_of_the_fourth_spark');
  assert.deepEqual(
    spark.map((row) => row.label),
    ['Void Archon'],
  );
  assert.match(spark[0].conditions[0], /Rupture Level 170\+/);
  assert.match(spark[0].chance, /^1 in 300\|/);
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
test('Pinnacle cards and search read current installed rules rather than old Codex copy', () => {
  const page = byId.get('codex-c30_Steps_16_Text');
  assert.match(page.paragraphs[0], /RL 160.*33%.*divisible by 5/);
  assert.match(page.paragraphs[0], /Catacomb Guardians from RL 160/);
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
