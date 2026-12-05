import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInThisContext } from 'node:vm';
import { build } from 'esbuild';
import { effectScope } from 'vue';

const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('../pricecheck/usePriceSearch.js', import.meta.url))],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
  external: ['vue'],
});
const { createRequire } = await import('node:module');
test('fresh Ctrl+D scan filters the premium helm, preserves manual checks and does not apply to Item Search', (t) => {
  const mockWindow = { addEventListener() {}, removeEventListener() {}, oath: { control() {} } };
  const oldWindow = globalThis.window;
  const oldDocument = globalThis.document;
  globalThis.document = { documentElement: { lang: 'en' } };
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  globalThis.window = mockWindow;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: () => null, setItem() {} },
  });
  const scope = effectScope();
  t.after(() => {
    scope.stop();
    if (oldWindow) globalThis.window = oldWindow;
    else delete globalThis.window;
    if (oldDocument) globalThis.document = oldDocument;
    else delete globalThis.document;
    if (oldStorage) Object.defineProperty(globalThis, 'localStorage', oldStorage);
    else delete globalThis.localStorage;
  });
  const mod = { exports: {} };
  runInThisContext('(function(module,exports,require){' + outputFiles[0].text + '})')(
    mod,
    mod.exports,
    createRequire(import.meta.url),
  );
  const { usePriceSearch } = mod.exports;
  const search = scope.run(usePriceSearch);
  const base = 'hallowed_helm';
  const imp = '10% increased Holy Damage';
  search.receiveSearchEvent({
    kind: 'catalog',
    bases: { [base]: 'Hallowed Helm' },
    uniques: {},
    implicits: { [base]: [imp] },
  });
  const labels = [
    '+X to Level of all Skill Gems',
    '+X to maximum Life',
    'Regenerate X Life per second',
  ];
  const item = {
    kind: 'item',
    source: 'clipboard',
    base,
    title: 'Oath Visage',
    uid: '',
    rarity: 'Rare',
    baseGrade: 95,
    implicit: [imp],
    rows: [],
    mods: Object.fromEntries(
      labels.map((label, i) => [label, [['skill_level'], ['life'], ['life_regen']][i]]),
    ),
    rolls: Object.fromEntries(labels.map((label, i) => [label, [[2], [95], [8]][i]])),
    tiers: Object.fromEntries(
      labels.map((label, i) => [
        label,
        [
          ['≈T1', ''],
          ['≈T2', ''],
          ['≈T1', ''],
        ][i],
      ]),
    ),
    sides: Object.fromEntries(labels.map((label, i) => [label, i === 2 ? 'Suffix' : 'Prefix'])),
  };
  search.receiveSearchEvent({ kind: 'scanning' });
  search.receiveSearchEvent(item);
  const active = () =>
    search.statGroups.value[0].rules.filter((rule) => !rule.disabled).map((rule) => rule.label);
  assert.deepEqual(active(), [labels[0]]);
  assert.equal(search.selectedCount.value, 1);
  assert.equal(search.searchBase.value, base);
  search.statGroups.value[0].rules.find((rule) => rule.label === labels[2]).disabled = false;
  search.receiveSearchEvent({ ...item, background: true });
  assert.deepEqual(active(), [labels[0], labels[2]]);
  const riven = 'X% increased Energy Shield';
  search.receiveSearchEvent({ kind: 'scanning' });
  search.receiveSearchEvent({
    ...item,
    rows: [
      [base, '', 'Rare', { skill_level: [2] }, { gloomsilver: 7 }, 'T1 fixture', 80, 1],
      [base, '', 'Rare', { riven95_defence_inc: [125] }, { gloomsilver: 8 }, 'T0 fixture', 80, 1],
    ],
    mods: { ...item.mods, [riven]: ['riven95_defence_inc'] },
    rolls: { ...item.rolls, [riven]: ['118'] },
    sides: { ...item.sides, [riven]: 'Prefix' },
    tiers: { ...item.tiers, [riven]: ['≈T0', '116–132'] },
  });
  assert.deepEqual(active(), [riven]);
  // One comparable survives the full listing filter, not just the checked-state UI.
  assert.deepEqual(
    search.display.value.map((row) => row[5]),
    ['T0 fixture'],
  );
  search.receiveSearchEvent({ ...item, source: 'trade' });
  assert.deepEqual(active(), []);
});
