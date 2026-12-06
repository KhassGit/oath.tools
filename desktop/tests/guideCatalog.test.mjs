import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findGuides } from '../guides/catalog.mjs';
import { formatUniqueMod } from '../guides/formatUniqueMod.mjs';

test('unique modifiers keep independent damage rolls and fixed effect durations', () => {
  assert.equal(
    formatUniqueMod({ label: 'Adds X to Y Physical Damage', lo: 12, hi: 18, lo2: 30, hi2: 38 }),
    'Adds 12–18 to 30–38 Physical Damage',
  );
  assert.equal(
    formatUniqueMod({
      label: 'X% increased Movement Speed for Y seconds on Kill',
      lo: 20,
      hi: 30,
      lo2: 3,
      hi2: 3,
    }),
    '20–30% increased Movement Speed for 3 seconds on Kill',
  );
});

const recipes = ['idols', 'equipment', 'uniques', 'materials'].flatMap((name) =>
  JSON.parse(readFileSync(new URL('../guides/' + name + '.json', import.meta.url), 'utf8')),
);
test('guide search combines category, goal and words across localized recipe fields', () => {
  assert.equal(findGuides(recipes, '', '', '').length, 14);
  assert.equal(findGuides(recipes, 'gear', '', '').length, 3);
  const results = findGuides(recipes, 'idols', 'target', '  ROUGH  идолы ');
  assert.ok(results.some((guide) => guide.recipe === 'Family Infusing'));
  assert.equal(findGuides(recipes, 'gear', '', 'nonexistent').length, 0);
});

test('new recipes can be found by ingredient and have four translations and artwork', () => {
  assert.equal(
    findGuides(recipes, 'uniques', 'target', 'Core Touched')[0].recipe,
    'Vowbinding: the Mark',
  );
  assert.equal(findGuides(recipes, 'materials', 'upgrade', 'Faceted')[0].recipe, 'Jewel Polishing');
  for (const guide of recipes) {
    for (const field of ['title', 'ingredients', 'outcome']) {
      assert.equal(guide[field].split('|').filter(Boolean).length, 4);
    }
    assert.ok(
      readFileSync(new URL('../public/market-art/' + guide.icon + '.webp', import.meta.url)).length,
    );
  }
});

test('every guide has a working practice recipe and mismatched tiers cannot transmute', async () => {
  const { practices, evaluatePractice, practiceOutput } = await import('../guides/practice.mjs');
  for (const { recipe } of recipes) {
    const items = practices[recipe].flatMap((s) => Array(s.count).fill(s.choices[0]));
    assert.equal(evaluatePractice(recipe, items), 'ready');
    assert.equal(evaluatePractice(recipe, items.slice(0, -1)), 'incomplete');
  }
  assert.equal(evaluatePractice('Rune Pressing', ['rI', 'rII', 'rI']), 'incompatible');
  assert.equal(practiceOutput('Jewel Polishing', ['cut', 'cut', 'cut']), 'faceted');
});

test('translated title prefixes and partial names precede incidental keyword matches', () => {
  const keyword = { title: 'Help|Справка', keys: 'регенерация' };
  const partial = { title: 'Mana|Быстрая регенерация маны' };
  const prefix = { title: 'Life regeneration|Регенерация здоровья' };
  assert.deepEqual(findGuides([keyword, partial, prefix], '', '', 'реген'), [
    prefix,
    partial,
    keyword,
  ]);
});

test('jackpot guide precedes reward sources for English and Russian spellings', async () => {
  const { lootGuides } = await import('../guides/lootGuides.js');
  const jackpot = lootGuides.find((guide) => guide.id === 'jackpot');
  const source = { title: 'The Core|Ядро', keys: 'jackpot джекпот' };
  for (const query of ['jackpot', 'jack pot', 'джекпот', 'джек пот']) {
    assert.deepEqual(findGuides([source, jackpot], '', '', query), [jackpot, source]);
  }
});

test('possessive item names rank first with straight, curly or omitted apostrophes', () => {
  const item = { title: "Nugiyen's Bladebrew", uniqueId: 'sr29_nugiyens_bladebrew' };
  const boss = { title: 'The Mire Colossus', keys: item.title };
  for (const query of [item.title, 'Nugiyen’s Bladebrew', 'Nugiyens Bladebrew']) {
    assert.deepEqual(findGuides([boss, item], '', '', query), [item, boss]);
  }
});

test('codex aliases rank after exact titles and before partial names', () => {
  const critical = { title: 'Critical strikes', aliases: ['Crits', 'криты'] };
  const partial = { title: 'Crits and triggers' };
  const exact = { title: 'Crits' };
  assert.deepEqual(findGuides([partial, critical, exact], '', '', 'crits'), [
    exact,
    critical,
    partial,
  ]);
  assert.deepEqual(findGuides([critical], '', '', 'КРИТЫ'), [critical]);
});

test('codex search includes translated note bodies and expanded article paragraphs', () => {
  const hint = {
    category: 'codex',
    title: 'Mana kept aside',
    notes: [['Guide', 'Reservation Efficiency|Эффективность резервирования']],
  };
  const article = {
    category: 'codex',
    title: 'Critical strikes',
    paragraphs: ['A hit deals 175 damage'],
  };
  for (const query of ['Reservation Efficiency', 'эффективность резервирования']) {
    assert.deepEqual(findGuides([article, hint], 'codex', '', query), [hint]);
  }
  assert.deepEqual(findGuides([hint, article], '', '', '175 damage'), [article]);
});

test('expanded codex articles keep their headings, notes and examples searchable', () => {
  const guide = {
    category: 'codex',
    title: 'Guide',
    headings: ['Scaling'],
    paragraphs: ['Hits'],
    notes: [['Modifier', 'Reservation']],
    playerExamples: [['Example', 'Огненный удар']],
  };
  for (const query of ['scaling', 'hits', 'reservation', 'огненный удар']) {
    assert.deepEqual(findGuides([guide], 'codex', '', query), [guide]);
  }
});

test('wiki search ranks the same base first across word-separating hyphens', () => {
  const ring = { category: 'bases', group: 'Ring', title: 'Two-Stone Ring' };
  const partial = { ...ring, title: 'Two-Stone Ring fragment' };
  for (const query of ['Two-Stone Ring', 'Two‑Stone Ring', 'two stone ring']) {
    assert.equal(findGuides([partial, ring], 'bases', 'Ring', query)[0], ring);
  }
});

test('exact base name precedes an item type alias', () => {
  const type = { category: 'itemTypes', title: 'Dwarven runes', aliases: ['Dwarven Rune'] };
  const base = { category: 'bases', title: 'Dwarven Rune' };
  assert.deepEqual(findGuides([type, base], '', '', 'Dwarven Rune'), [base, type]);
});

test('the jackpot guide qualifies both localized estimates before giving numbers', async () => {
  const { lootGuides } = await import('../guides/lootGuides.js');
  const { coreEstimateCaveat } = await import('../guides/coreRoll.mjs');
  const [english, russian] = lootGuides
    .find((guide) => guide.id === 'jackpot')
    .paragraphs[0].split('|');
  assert.ok(english.startsWith(coreEstimateCaveat.en));
  assert.ok(russian.startsWith(coreEstimateCaveat.ru));
});

test('Core estimates keep the two special reward pools out of Standard Core', async () => {
  const { coreRoll } = await import('../guides/coreRoll.mjs');
  const roll = (land) => coreRoll({ slots: 0, rl: 200, depth: 200, level: 84, land });
  const specialRows = (land) => roll(land).filter((row) => Object.hasOwn(row.parts, 'land'));
  assert.deepEqual(specialRows('standard'), []);
  assert.deepEqual(specialRows(undefined), []);
  assert.deepEqual(specialRows('unrecognized'), []);
  assert.deepEqual(
    specialRows('sigil_unmade').map((row) => [row.id, row.chance]),
    [['chaos_heart_of_entropy', 0.15]],
  );
  assert.deepEqual(
    specialRows('sundered_sky').map((row) => [row.id, row.chance]),
    [
      ['chaos_ninefold_quiver', 0.0375],
      ['chaos_sundered_vow', 0.0375],
      ['core_link_of_the_sundered_chain', 0.0375],
      ['drune_falling_sky', 0.0375],
    ],
  );
  const band = (land) => roll(land).find((row) => row.id === 'deep_forged_band');
  assert.ok(band('standard').chance > 0);
  assert.deepEqual(band('standard'), band('sigil_unmade'));
});

test('Heart of Entropy item examples only show the sourced special Core mode', async () => {
  const { coreExampleSummary, coreRoll, STANDARD_CORE_LAND } =
    await import('../guides/coreRoll.mjs');
  const modes = [STANDARD_CORE_LAND, 'sundered_sky', 'sigil_unmade'];
  const examples = (id) =>
    modes.map((land) => [
      land,
      coreRoll({ slots: 0, rl: 200, depth: 200, level: 84, land }).find((row) => row.id === id),
    ]);
  for (const locale of ['en', 'ru']) {
    assert.match(
      coreExampleSummary(examples('chaos_heart_of_entropy'), locale),
      /^Sigil Unmade · 15\s*%$/u,
    );
    assert.match(coreExampleSummary(examples('deep_forged_band'), locale), /^\d/u);
  }
});
