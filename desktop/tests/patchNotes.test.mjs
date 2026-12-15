import assert from 'node:assert/strict';
import test from 'node:test';
import { categories, findGuides, translate } from '../guides/catalog.mjs';
import { matchesPatchQuery, patchKind } from '../guides/patchChangeExplorer.mjs';
import { applyWikiDiscovery } from '../guides/wikiDiscovery.mjs';
import {
  latestPatchNoteId,
  patchNoteFor,
  patchNotes,
  sortPatchHistory,
} from '../guides/patchNotes.mjs';

test('patch history sorts numerically by patch and hotfix, independent of input and labels', () => {
  const fixtures = [
    { id: '102.2', patch: 102, hotfix: 2 },
    { id: '99.12', patch: 99, hotfix: 12 },
    { id: '102.10', patch: 102, hotfix: 10 },
    { id: '103', patch: 103, hotfix: 0 },
    { id: '102', patch: 102, hotfix: 0 },
  ];
  assert.deepEqual(
    sortPatchHistory(fixtures).map((row) => row.id),
    ['103', '102.10', '102.2', '102', '99.12'],
  );
  assert.equal(fixtures[0].id, '102.2');
  assert.equal(latestPatchNoteId, 'patch-115');
});

test('patch notes are separate, versioned and searchable offline', () => {
  const newest = patchNoteFor({ category: 'patchNotes', id: 'patch-104' });
  const previous = patchNoteFor({ category: 'patchNotes', id: 'patch-103' });
  const hotfix = patchNoteFor({ category: 'patchNotes', id: 'patch-102-hotfix-1' });
  const base = patchNoteFor({ category: 'patchNotes', id: 'patch' });
  assert.equal(translate(categories.patchNotes, 'en'), 'Patch Notes');
  assert.match(newest.title, /Patch 104/);
  assert.match(previous.title, /Patch 103/);
  assert.match(newest.sourceLabel, /developer announcement/);
  assert.ok(findGuides(patchNotes, 'patchNotes', '', 'Cast on Crit').includes(newest));
  assert.match(translate(newest.sections[0][1][0], 'ru'), /72%/);
  assert.ok(findGuides(patchNotes, 'patchNotes', '', 'Inscribed Quartz').includes(newest));
  assert.match(newest.sourceLabel, /27176346/);
  assert.deepEqual(
    newest.sections.map(([heading]) => patchKind(heading)),
    ['buff', 'change', 'nerf', 'change', 'fix'],
  );
  assert.match(hotfix.title, /Patch 102 · Hotfix 1/);
  assert.match(base.title, /Patch 102 · Online reset/);
  assert.deepEqual(findGuides(patchNotes, 'patchNotes', '', ''), patchNotes);
  assert.equal(findGuides(patchNotes, '', '', 'Game patch')[0], base);
  assert.equal(findGuides(patchNotes, '', '', 'Cogfall Yards')[0], base);
  assert.ok(findGuides(patchNotes, '', '', 'Split Shot').includes(hotfix));
  for (const note of [hotfix, base]) {
    for (const text of [note.title, note.summary, ...note.sections.flat(2)])
      assert.equal(text.split('|').filter(Boolean).length, 4);
  }
  assert.match(base.keys, /12–14% in the patch notes, 30–35% in the catalog/);
  assert.match(base.keys, /Actual in-game rolls are unconfirmed/);
  assert.match(base.keys, /catch-up XP was removed/);
  assert.match(hotfix.keys, /Clearing RL 79 unlocks the Riven Atlas/);
  assert.doesNotMatch(base.keys, /Clearing RL 79 unlocks the Riven Atlas/);
});

test('legacy Game patch bookmarks reach the base patch, not an installed ID dump', () => {
  assert.equal(
    patchNoteFor({ category: 'codex', id: 'patch' }),
    patchNotes.find((note) => note.id === 'patch'),
  );
  assert.equal(
    patchNoteFor({ category: 'patchNotes', id: 'patch-102-hotfix-1' }),
    patchNotes.find((note) => note.id === 'patch-102-hotfix-1'),
  );
  assert.equal(patchNoteFor({ category: 'codex', id: 'patch-102-hotfix-1' }), undefined);
  assert.equal(patchNoteFor({ category: 'gems', id: 'patch' }), undefined);
});

test('Patch 106 is searchable offline and distinguishes notes from archive numbers', () => {
  const note = patchNoteFor({ category: 'patchNotes', id: 'patch-106' });
  assert.ok(findGuides(patchNotes, 'patchNotes', '', 'Orsa').includes(note));
  assert.match(note.sourceLabel, /supplied Patch 106 notes/);
  assert.equal(note.sections.length, 5);
  assert.ok(note.comparisons.some((row) => row.term === 'Shock' && row.after === '25% each'));
  assert.ok(
    note.fileComparison.rows.some(
      (row) => row.term === 'Unholy Void' && row.before === '0.7' && row.after === '1.0',
    ),
  );
  assert.equal(note.fileComparison.to, 'Build 106');
});

test('Patch 107 distinguishes hero level, gem level and raw archive fields', () => {
  const note = patchNoteFor({ category: 'patchNotes', id: 'patch-107' });
  assert.ok(findGuides(patchNotes, 'patchNotes', '', 'Mercenaries').includes(note));
  for (const keyword of ['Orsa', 'Hunter', 'Riven Tier', 'Sky Swords', 'Oathrune', 'Jarl']) {
    assert.ok(findGuides(patchNotes, 'patchNotes', '', keyword).includes(note), keyword);
  }
  assert.equal(note.hotfix, 0);
  assert.match(note.sourceLabel, /supplied Patch 107 notes/);
  const blade = note.comparisons.find((row) => row.term === 'Blade Vortex');
  assert.match(blade.aspect, /Early gem damage/);
  assert.match(blade.note, /gem-level-20 damage is unchanged/);
  assert.equal(blade.after, '≈3×');
  const raw = note.fileComparison.rows.find((row) => row.term === 'Blade Vortex');
  assert.deepEqual([raw.before, raw.after, raw.kind], ['3.45', '13.8', 'change']);
  assert.match(note.fileComparison.note, /not a level-20 damage multiplier/);
  assert.deepEqual([note.fileComparison.from, note.fileComparison.to], ['Build 106', 'Build 107']);
  for (const text of [note.title, note.summary, note.sourceLabel, ...note.sections.flat(2)]) {
    assert.equal(text.split('|').filter(Boolean).length, 4);
  }
});

test('Patch 108 is localized and separates in-game notes from raw archive coefficients', () => {
  const note = patchNoteFor({ category: 'patchNotes', id: 'patch-108' });
  assert.equal(note.hotfix, 0);
  assert.match(note.sourceLabel, /in-game Patch 108 notes.*27246684/);
  for (const keyword of [
    'Venom Spark',
    'Unholy Void',
    'Hunter',
    'Riven Tier',
    'Mercenaries',
    'Red Turning',
    'Cast on Crit',
  ]) {
    assert.ok(findGuides(patchNotes, 'patchNotes', '', keyword).includes(note), keyword);
  }
  for (const text of [note.title, note.summary, note.sourceLabel, ...note.sections.flat(2)]) {
    assert.equal(text.split('|').filter(Boolean).length, 4);
  }
  assert.deepEqual([note.fileComparison.from, note.fileComparison.to], ['Build 107', 'Build 108']);
  assert.match(note.fileComparison.note, /not a DPS measurement/);
  assert.equal(note.comparisons.find((row) => row.term === 'Venom Spark').after, '1.65×');
  const raw = note.fileComparison.rows.find((row) => row.term === 'Venom Spark');
  assert.deepEqual([raw.before, raw.after], ['6.798', '11.217']);
});

test('Patch 109 is localized, searchable and distinguishes notes from raw game data', () => {
  const note = patchNoteFor({ category: 'patchNotes', id: 'patch-109' });
  assert.match(note.sourceLabel, /supplied Patch 109 notes/);
  assert.match(note.keys, /public curse record still describes Poison hits/);
  for (const keyword of ['Lightning Arrow', 'Woe of Withering', 'Dark Wager', 'Venom Golem']) {
    assert.ok(findGuides(patchNotes, 'patchNotes', '', keyword).includes(note), keyword);
  }
  for (const text of [note.title, note.summary, note.sourceLabel, ...note.sections.flat(2)]) {
    assert.equal(text.split('|').filter(Boolean).length, 4);
  }
  assert.deepEqual([note.fileComparison.from, note.fileComparison.to], ['Build 108', 'Build 109']);
  const rows = note.comparisons.filter((row) => row.term === 'Venom Golem');
  assert.deepEqual(
    rows.map(({ kind, after }) => [kind, after]),
    [
      ['buff', '1.39×'],
      ['nerf', '2%'],
    ],
  );
});

test('Patch 110 expanded summary is localized and separate from the table comparison', () => {
  const note = patchNoteFor({ category: 'patchNotes', id: 'patch-110' });
  assert.match(note.sourceLabel, /Broken Muffin.*game-table comparison is separate/);
  const vowbinding = note.sections.flat(2).find((text) => text.startsWith('Vowbinding'));
  assert.ok(vowbinding);
  assert.match(vowbinding.split('|')[0], /Marked red.*same slot.*spent the rare without adding/);
  assert.doesNotMatch(note.keys, /no longer consumes a Core Touched rare/);
  for (const word of [
    'Mettle',
    'Forge Potential',
    'Rime Orb',
    'Facebreaker',
    'Dwarven Mending',
    'Vowbinding',
    'Mirror Oath',
    'Training Post',
  ]) {
    assert.ok(findGuides(patchNotes, 'patchNotes', '', word).includes(note), word);
  }
  for (const text of [note.title, note.summary, note.sourceLabel, ...note.sections.flat(2)]) {
    assert.equal(text.split('|').filter(Boolean).length, 4);
  }
  assert.deepEqual(
    note.sections.map(([heading]) => patchKind(heading)),
    ['change', 'change', 'fix', 'change'],
  );
  assert.deepEqual(
    note.comparisons.map(({ before, after, kind }) => [before, after, kind]),
    [
      ['1×', '≈50×', 'change'],
      ['Forge Potential', 'Mettle', 'change'],
      ['Winter Orb', 'Rime Orb', 'change'],
      ['Facebreaker', 'Bare Oath', 'change'],
      ['Blade Vortex', 'Circling Blades', 'change'],
      ['Earthshatter', 'Fissure Slam', 'change'],
      ['Spell Echo', 'Twofold Cast', 'change'],
      ['Elemental Focus', 'Pure Elements', 'change'],
      ['Concentrated Effect', 'Dense Force', 'change'],
      ['Controlled Destruction', 'Measured Ruin', 'change'],
      ['Vicious Projectiles', 'Barbed Shots', 'change'],
      ['Volatile Dead', 'Ember Dead', 'change'],
    ],
  );
  assert.equal(note.fileComparison, undefined);
});

test('Patch 110 rename rows resolve both search names to the same gem ID', () => {
  const note = patchNoteFor({ category: 'patchNotes', id: 'patch-110' });
  const expected = [
    'blade_vortex',
    'earthshatter',
    'spell_echo',
    'elemental_focus',
    'concentrated',
    'controlled_destruction',
    'vicious_projectiles',
    'volatile_dead',
  ];
  const rows = note.comparisons.filter(({ article }) => article?.category === 'gems');
  assert.deepEqual(
    rows.map(({ article }) => article.id),
    expected,
  );
  const gems = rows.map(({ before, article }) => ({ ...article, title: before }));
  applyWikiDiscovery(gems);
  for (const [index, { before, after, kind, note: label }] of rows.entries()) {
    assert.equal(kind, 'change');
    assert.equal(label.split('|').filter(Boolean).length, 4);
    for (const name of [before, after]) {
      assert.ok(matchesPatchQuery(name, before, after));
      assert.equal(findGuides(gems, 'gems', '', name)[0], gems[index]);
    }
  }
});

test('Patch 111 remains linked and keeps developer notes separate from game tables', () => {
  const note = patchNoteFor({ category: 'patchNotes', id: 'patch-111' });
  assert.ok(patchNotes.includes(note));
  assert.match(note.sourceLabel, /developer notes.*110 → 111.*separate/);
  assert.equal(note.fileComparison, undefined);
  for (const term of ['TORMENT', 'Oathfire', 'Skyhunter', 'Last to Fall', 'Grukk']) {
    assert.ok(findGuides(patchNotes, 'patchNotes', '', term).includes(note), term);
  }
  for (const text of [note.title, note.summary, note.sourceLabel, ...note.sections.flat(2)]) {
    assert.equal(text.split('|').filter(Boolean).length, 4);
  }
  for (const locale of ['en', 'ru', 'zh', 'ko']) {
    const lines = note.sections.flatMap(([, rows]) => rows.map((row) => translate(row, locale)));
    for (const term of ['Torment XX', 'TORMENT', 'Unholy Void', '18%', 'Orbiting Hammers']) {
      assert.ok(
        lines.some((line) => line.includes(term)),
        `${locale}: ${term}`,
      );
    }
  }
});

test('Patch 112 is searchable offline in all four locales and separate from the archive comparison', () => {
  const note = patchNoteFor({ category: 'patchNotes', id: 'patch-112' });
  assert.ok(patchNotes.includes(note));
  assert.match(note.sourceLabel, /developer notes.*111 → 112.*separate/);
  assert.equal(note.fileComparison, undefined);
  for (const term of ['Oathkin', 'Affliction', 'Steadfast Heart', 'The Kindled Ward', 'Pinnacle']) {
    assert.ok(findGuides(patchNotes, 'patchNotes', '', term).includes(note), term);
  }
  for (const text of [note.title, note.summary, note.sourceLabel, ...note.sections.flat(2)]) {
    assert.equal(text.split('|').filter(Boolean).length, 4);
  }
  for (const locale of ['en', 'ru', 'zh', 'ko']) {
    const lines = note.sections.flatMap(([, rows]) => rows.map((row) => translate(row, locale)));
    for (const term of [
      'Oathkin',
      'Affliction',
      'Steadfast Heart',
      '26%',
      '43%',
      '120',
      '150',
      '180',
    ]) {
      assert.ok(
        lines.some((line) => line.includes(term)),
        `${locale}: ${term}`,
      );
    }
  }
});

test('Patch 113 remains searchable and its table comparison is separate', () => {
  const note = patchNoteFor({ category: 'patchNotes', id: 'patch-113' });
  assert.equal(note.patch, 113);
  assert.match(note.sourceLabel, /developer notes.*112 → 113.*separate/);
  assert.equal(note.fileComparison, undefined);
  for (const term of [
    'Homeward',
    'Unholy Void',
    'The Mirror Oath',
    'Inscribed Quartz',
    'Pinnacle Fragments',
  ]) {
    assert.ok(findGuides(patchNotes, 'patchNotes', '', term).includes(note), term);
  }
  for (const row of [note.title, note.summary, note.sourceLabel, ...note.sections.flat(2)]) {
    assert.equal(row.split('|').filter(Boolean).length, 4);
  }
  for (const locale of ['en', 'ru', 'zh', 'ko']) {
    const lines = note.sections.flatMap(([, rows]) => rows.map((row) => translate(row, locale)));
    for (const term of ['Homeward', '35%', 'Unholy Void', '80%', '15%', 'Inscribed Quartz']) {
      assert.ok(
        lines.some((line) => line.includes(term)),
        `${locale}: ${term}`,
      );
    }
  }
});

test('Patch 114 highlights ailment inheritance and delayed 113 entries in four locales', () => {
  const note = patchNoteFor({ category: 'patchNotes', id: 'patch-114' });
  assert.equal(note.patch, 114);
  assert.equal(note.hotfix, 0);
  assert.match(note.sourceLabel.split('|')[0], /table comparison is separate/);
  const lines = note.sections.flatMap(([, rows]) => rows);
  assert.ok(lines.every((line) => line.split('|').length === 4));
  assert.ok(lines.some((line) => /Poison, Bleeding and Ignite inherit/.test(line)));
  assert.ok(lines.some((line) => /Shield Throw buff.*take effect in 114/.test(line)));
});

test('Patch 115 is searchable offline with distinct declared mechanics and table history', () => {
  const note = patchNoteFor({ category: 'patchNotes', id: 'patch-115' });
  assert.equal(patchNotes[0], note);
  assert.equal(note.hotfix, 0);
  assert.match(translate(note.sourceLabel, 'en'), /114 → 115 table comparison is separate/);
  const fields = [
    note.title,
    note.summary,
    note.sourceLabel,
    ...note.sections.flatMap(([title, rows]) => [title, ...rows]),
  ];
  for (const field of fields) {
    assert.equal(field.split('|').filter((value) => value.trim()).length, 4);
  }
  for (const query of [
    'Brutal Edge',
    'Maim',
    'Viper Fang',
    'Toll of Dread',
    'Tormented Oathbreak',
  ]) {
    assert.ok(findGuides(patchNotes, 'patchNotes', '', query).includes(note), query);
  }
  assert.match(translate(note.summary, 'ru'), /до 25 раз на врага/);
  assert.match(translate(note.sections[0][1][0], 'en'), /Maim support penetrates 20%/);
});
