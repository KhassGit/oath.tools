import assert from 'node:assert/strict';
import test from 'node:test';
import { findGuides } from '../guides/catalog.mjs';
import { patchNotes } from '../guides/patchNotes.mjs';
import { gateBossGuide } from '../guides/bossGuides.mjs';
import { PINNACLE_ID, pinnacleGuide } from '../guides/pinnacleGuide.mjs';
import { patch111GateLastStand, patch111PinnacleLife } from '../guides/patch111.mjs';
import {
  patch112ForgeGold,
  patch112GuardianGateEnrage,
  patch112PinnacleLife,
} from '../guides/patch112.mjs';
import { patchFileComparisons } from '../guides/patchChangeExplorer.mjs';
import { patchTermGuides } from '../guides/patchTermGuides.mjs';
import { patchTermSegments, patchTermTargets } from '../guides/patchTermLinks.mjs';

const targets = patchTermTargets.map(([category, id]) => ({ category, id }));

test('patch links resolve full names to exact articles and leave unresolved terms as text', () => {
  const text = 'The Cogfall Yards, The Gnome Realms, and Wild Trog’s Thunderchord';
  const segments = patchTermSegments(text, targets);
  assert.equal(segments.map((s) => s.text).join(''), text);
  assert.deepEqual(
    segments.flatMap((s) => s.entry?.id || []),
    ['cogfall-yards', 'gnomes', 'unique-community_wild_trogs_thunderchord'],
  );
  assert.equal(
    patchTermSegments('The Cogfall Yards', [{ category: 'loot', id: 'cogfall-yards' }]).some(
      (s) => s.entry,
    ),
    false,
  );
  assert.equal(
    patchTermSegments('Wild Quiverling', targets).some((s) => s.entry),
    false,
  );
  assert.equal(patchTermSegments('The Cogfall Yards가', targets)[1].entry.id, 'cogfall-yards');
  assert.equal(patchTermSegments('打开裂隙地图集即可', targets)[1].entry.id, 'riven-atlas');
});

test('both articles are independently searchable and evidence limits remain visible', () => {
  const yards = patchTermGuides.find((entry) => entry.id === 'cogfall-yards');
  const atlas = patchTermGuides.find((entry) => entry.id === 'riven-atlas');
  assert.equal(
    findGuides([...patchNotes, ...patchTermGuides], '', '', 'The Cogfall Yards')[0],
    yards,
  );
  assert.equal(findGuides(patchTermGuides, 'mechanics', '', 'Атлас Ривен')[0], atlas);
  assert.match(
    yards.paragraphs[2],
    /Cogfall-specific unlock, spawn chance or unique drop was not verified/,
  );
  const { from, to, note, rows } = patchFileComparisons.patch;
  assert.equal(from, 'Patch 101 Playtest');
  assert.equal(to, 'Patch 102');
  assert.match(note, /not measured DPS/);
  assert.match(note, /do not identify which Patch 102 update/);
  assert.deepEqual(
    rows.map(({ term, before, after, kind }) => [term, before, after, kind]),
    [
      ['Leap Slam', '2.898', '3.6225', 'files'],
      ['Rain of Arrows', '2.2963', '3.2148', 'files'],
      ['Caustic Arrow', '3.1911', '4.4675', 'files'],
    ],
  );
  const hotfix = patchFileComparisons['patch-102-hotfix-1'];
  assert.equal(hotfix.from, 'Patch 102');
  assert.match(hotfix.to, /Hotfix 1/);
  assert.equal(hotfix.missingBaseline, true);
  assert.deepEqual(hotfix.rows, []);
  assert.ok(
    patchTermSegments('Leap Slam', targets).some((segment) => segment.entry?.id === 'leap_slam'),
  );
});

test('Orbit of the Forge opens the War Crown, not the identically named Capstone', () => {
  const unrelated = {
    category: 'codex',
    id: 'dragonling-paladin_hammerbearer_capstone',
    title: 'Orbit of the Forge',
  };
  const warCrown = patchTermGuides.find(
    (row) => row.id === 'dragonling-paladin_a2_hammerbearer_war',
  );
  const catalog = [unrelated, ...patchTermGuides];
  assert.equal(patchTermSegments('Orbit of the Forge', [unrelated])[1].entry, undefined);
  assert.equal(patchTermSegments('Orbit of the Forge', catalog)[1].entry, warCrown);
  assert.equal(findGuides(patchTermGuides, '', '', 'Orbit of the Forge')[0], warCrown);
  assert.match(warCrown.paragraphs[0], /25% more damage for Orbit skills/);
  assert.match(warCrown.paragraphs[1], /applies to the War Crown, not the Capstone/);
  const prose = patchNotes
    .find((note) => note.id === 'patch')
    .sections.flat(2)
    .find((text) => text.includes('Orbit of the Forge'));
  assert.ok(patchTermSegments(prose, catalog).some((segment) => segment.entry === warCrown));
});
test('future notes link unique catalog titles without editing the curated alias list', () => {
  const orb = { category: 'gems', id: 'winter_orb', title: 'Winter Orb|Зимняя сфера', sprite: 0 };
  const ward = {
    category: 'uniqueItems',
    id: 'unique-the_kindled_ward',
    title: 'The Kindled Ward',
    imageSrc: './market-art/kindled.webp',
  };
  const item = {
    category: 'uniqueItems',
    id: 'test-item',
    title: "Scout's Stone",
    icon: 'test-stone',
  };
  const catalog = [
    orb,
    ward,
    item,
    { category: 'patchNotes', id: 'internal-qa', title: 'Synthetic QA' },
  ];
  const prose =
    'WINTER  ORB, Зимняя сфера и The Kindled Ward; Scout’s Stone. Winter Orbital is unrelated. Synthetic QA.';
  const sections = patchTermSegments(prose, catalog);
  assert.equal(sections.map((part) => part.text).join(''), prose);
  assert.deepEqual(
    sections.flatMap((part) => part.entry || []),
    [orb, orb, ward, item],
  );
  assert.equal(
    patchTermSegments('Winter Orb', catalog).find((part) => part.entry)?.entry.sprite,
    0,
  );
});

test('colliding names are not guessed and common stand-alone statistics are not linked', () => {
  const long = { category: 'gems', id: 'winter_orb', title: 'Winter Orb' };
  const collision = { category: 'passiveNodes', id: 'passive-plate', title: 'Winter Orb' };
  const defense = { category: 'characterStats', id: 'life', title: 'Life' };
  const related = { category: 'gems', id: 'orb', title: 'Orb' };
  assert.ok(
    !patchTermSegments('Winter Orb and Life', [long, collision, defense, related]).some(
      (part) => part.entry,
    ),
  );
  assert.equal(patchTermSegments('Winter Orb', [long])[1].entry, long);
});

test('Effectiveness and its player-facing label find the same glossary entry', () => {
  const keyword = patchTermGuides.find((entry) => entry.id === 'weapon-damage-effectiveness');
  for (const word of ['Effectiveness', 'Weapon damage multiplier', 'Множитель урона оружия']) {
    assert.equal(findGuides(patchTermGuides, '', '', word)[0], keyword);
  }
  assert.match(keyword.paragraphs[1], /2\.3054× to 3\.45×/);
  assert.match(keyword.paragraphs[1], /49\.6% increase in this coefficient alone/);
});

test('Patch 105 keyword links distinguish mechanics, skill families and uniques', () => {
  const shock = { category: 'codex', id: 'ailment-shock', title: 'Shock' };
  const thunderchord = {
    category: 'uniqueItems',
    id: 'unique-community_wild_trogs_thunderchord',
    title: "Wild Trog's Thunderchord",
  };
  const passive = { category: 'passiveNodes', id: 'passive-cleave_n1', title: 'Aftershock' };
  const storm = { category: 'gems', id: 'storm_brand', title: 'Storm Spark' };
  const banner = { category: 'gems', id: 'war_banner_skill', title: 'War Banner' };
  const catalog = [shock, thunderchord, passive, storm, banner, ...patchTermGuides];
  const prose =
    'Aftershock produces a quake. Extra Shock slots. Spark damage, Storm Spark, Wild Trog’s Thunderchord. Thunderchord rolls, warcries and banners, War Banner.';
  const segments = patchTermSegments(prose, catalog);
  assert.equal(segments.map(({ text }) => text).join(''), prose);
  assert.deepEqual(
    segments.flatMap(({ entry }) => (entry ? [entry.id] : [])),
    [
      'slam-aftershock',
      'ailment-shock',
      'spark-skills',
      'storm_brand',
      thunderchord.id,
      thunderchord.id,
      'warcries-and-banners',
      'war_banner_skill',
    ],
  );
  for (const id of ['slam-aftershock', 'spark-skills', 'warcries-and-banners']) {
    const guide = patchTermGuides.find((entry) => entry.id === id);
    assert.ok(guide.paragraphs.every((paragraph) => paragraph.split('|').length === 4));
  }
  assert.ok(patchTermSegments('Aftershock', [passive]).every(({ entry }) => !entry));
  assert.ok(patchTermSegments('Sparklers and Shockwave', catalog).every(({ entry }) => !entry));
});

test('Tormented Oathbreak is searchable and linked from the Atlas and Patch 111', () => {
  const guide = patchTermGuides.find((entry) => entry.id === 'tormented-oathbreak');
  const atlas = patchTermGuides.find((entry) => entry.id === 'riven-atlas');
  const note = patchNotes.find((entry) => entry.id === 'patch-111');
  for (const alias of ['Torment Core', 'Cracked Oathstone', 'треснувший Oathstone']) {
    assert.equal(findGuides(patchTermGuides, 'mechanics', '', alias)[0], guide);
  }
  assert.equal(guide.group, 'ruptures');
  assert.ok(atlas.related.includes(guide.id));
  assert.deepEqual(guide.related, [atlas.id, note.id]);
  assert.match(guide.paragraphs[0], /Clear Riven Tier 100/);
  assert.match(guide.paragraphs[3], /not the drop rate of the Core/);
  const coreLine = note.sections.flat(2).find((line) => line.includes('cracked Oathstone'));
  assert.ok(coreLine);
  assert.ok(patchTermSegments(coreLine, patchTermGuides).some((part) => part.entry === guide));
  assert.ok(guide.headings.every((heading) => heading.split('|').length === 4));
  assert.ok(guide.paragraphs.every((paragraph) => paragraph.split('|').length === 4));
  assert.ok(patchTermSegments(note.summary, patchTermGuides).some((part) => part.entry === guide));
});

test('Patch 111 encounter rules link to the permanent Bosses guides in four languages', () => {
  const note = patchNotes.find(({ id }) => id === 'patch-111');
  const locations = { TestBoss: { fragment: 'Fragment', alias: 'test_boss', fragmentLevel: 100 } };
  const pinnacle = { ...pinnacleGuide(locations), id: PINNACLE_ID, category: 'bosses' };
  const gate = gateBossGuide([]);
  for (const [guide, callout] of [
    [pinnacle, patch111PinnacleLife],
    [gate, patch111GateLastStand],
  ]) {
    const position = guide.paragraphs.indexOf(callout);
    assert.ok(position >= 0);
    assert.equal(guide.headings[position].split('|').length, 4);
    assert.match(guide.headings[position], /111/);
    assert.ok(guide.related.includes(note.id));
    assert.ok(note.sections.flat(2).includes(callout));
    assert.equal(callout.split('|').length, 4);
    for (const localized of callout.split('|')) {
      assert.ok(
        patchTermSegments(localized, [pinnacle, gate]).some(({ entry }) => entry === guide),
      );
    }
  }
  assert.match(patch111PinnacleLife, /1\.5.*3%.*5%/);
  assert.match(patch111GateLastStand, /where it cannot happen/);
  assert.ok(gate.damageTables.every(({ title }) => title.includes('104')));
});

test('Patch 112 boss rules link both ways and keep the historical Patch 111 rules', () => {
  const note = patchNotes.find(({ id }) => id === 'patch-112');
  const locations = { TestBoss: { fragment: 'Fragment', alias: 'test_boss', fragmentLevel: 100 } };
  const pinnacle = { ...pinnacleGuide(locations), id: PINNACLE_ID, category: 'bosses' };
  const gate = gateBossGuide([]);
  for (const [guide, callout] of [
    [pinnacle, patch112PinnacleLife],
    [gate, patch112GuardianGateEnrage],
  ]) {
    const position = guide.paragraphs.indexOf(callout);
    assert.ok(position >= 0);
    assert.match(guide.headings[position], /112/);
    assert.ok(guide.related.includes(note.id));
    assert.ok(note.sections.flat(2).includes(callout));
    for (const text of callout.split('|')) {
      assert.ok(
        patchTermSegments(text, [pinnacle, gate]).some(({ entry }) => entry === guide),
        text,
      );
    }
  }
  assert.match(patch112PinnacleLife, /2\.5×.*180/);
  assert.match(patch112GuardianGateEnrage, /120.*150/);
  assert.ok(pinnacle.paragraphs.includes(patch111PinnacleLife));
  assert.ok(gate.paragraphs.includes(patch111GateLastStand));
  assert.ok(note.sections.flat(2).includes(patch112ForgeGold));
  for (const [text, currency] of patch112ForgeGold
    .split('|')
    .map((line, i) => [line, [/gold/i, /золот/i, /金币/, /골드/][i]])) {
    assert.match(text, currency);
    assert.match(text, /6%/);
  }
});
