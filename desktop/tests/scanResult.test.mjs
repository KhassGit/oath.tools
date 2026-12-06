import assert from 'node:assert/strict';
import test from 'node:test';
import { createScanHandler } from '../pricecheck/scanEvents.js';
import {
  priceByIdentity,
  scannedModifiers,
  selectInitialPriceCheckRules,
  selectRareTierZero,
} from '../pricecheck/scanResult.mjs';

test('refresh preserves selected bounds while a fresh scan uses the new item rolls', () => {
  const label = 'X% increased Energy Shield';
  const scan = {
    mods: { [label]: ['riven95_defence_inc'] },
    rolls: { [label]: ['126'] },
    tiers: { [label]: ['T0', '116–132'] },
    sides: { [label]: 'Prefix' },
  };
  const [first] = scannedModifiers(scan, []);
  first.axes[0].value = 120;
  first.axes[0].disabled = false;
  const [refresh] = scannedModifiers({ ...scan, background: true }, [first]);
  assert.equal(refresh.axes[0].value, 120);
  assert.equal(refresh.axes[0].disabled, false);
  const [fresh] = scannedModifiers(scan, [first]);
  assert.equal(fresh.axes[0].value, 126);
  assert.equal(fresh.axes[0].disabled, true);
  assert.deepEqual(fresh.tier, ['T0', '116–132']);
});

test('source labels distinguish observed tiers and Vows from candidate affix IDs', () => {
  const data = { mods: { Life: ['life', 'riven95_life'] }, rolls: { Life: [100] } };
  assert.equal(scannedModifiers(data, [])[0].origin, '');
  assert.equal(scannedModifiers({ ...data, tiers: { Life: ['T0', ''] } }, [])[0].origin, 'Riven');
  assert.equal(scannedModifiers({ ...data, origins: { Life: 'Vow 1' } }, [])[0].origin, 'Vow 1');
});

test('fresh rare scan selects only unambiguous T0 rolls and keeps the observed minimum', () => {
  const rules = [undefined, '≈T4', '≈T0', 'T0', '≈T0/T1'].map((tier) => ({
    observedTier: tier && [tier],
    min: 57,
    disabled: false,
  }));
  selectRareTierZero(rules, 'Unique');
  assert.ok(rules.every((r) => !r.disabled));
  selectRareTierZero(rules, 'Rare');
  assert.deepEqual(
    rules.map((r) => r.disabled),
    [true, true, false, false, true],
  );
  assert.ok(
    rules.filter((r) => !r.disabled).every((r) => r.tier === 0 && r.exactTier && r.min === 57),
  );
  const ambiguous = [{ observedTier: ['≈T0/T1'], disabled: false }];
  selectRareTierZero(ambiguous, 'Rare');
  assert.equal(ambiguous[0].disabled, false);
});

test('fixed runes and named uniques open by identity while rolled dwarf runes keep their rolls', () => {
  for (const data of [
    { base: 'rune_ior' },
    { base: 'matpack_ember' },
    { base: 'dwarven_rune', uid: 'grave_rot' },
  ])
    assert.equal(priceByIdentity(data), true);
  assert.equal(priceByIdentity({ base: 'dwarven_rune', rarity: 'Rare' }), false);
});

test('Truesworn defaults select the good T1 on the Hallowed Helm, not incidental filters', () => {
  const make = (id, tier, side = 'Suffix', min = 5) => ({
    ids: [id],
    observedTier: [tier],
    disabled: false,
    tier: '',
    side,
    min,
  });
  const rules = [
    { ...make('implicit', '', 'Implicit'), implicit: '10% increased Holy Damage' },
    make('defence_inc', 'T4', 'Prefix'),
    make('skill_level', '≈T1', 'Prefix', 2),
    make('life', 'T2', 'Prefix', 95),
    make('dex', 'T2'),
    make('es_recharge', 'T2'),
    make('light_res', 'T2'),
    make('life_regen', 'T1'),
    make('life', '≈T1/T2'),
  ];
  selectInitialPriceCheckRules(rules, { rarity: 'Rare', baseGrade: 95 });
  assert.deepEqual(
    rules.filter(({ disabled }) => !disabled).map(({ ids, tier, min }) => [ids[0], tier, min]),
    [['skill_level', 1, 2]],
  );
  assert.equal(rules.length, 9);
  // Disabled rules are not removed: a player can use any of them manually.
  rules[7].disabled = false;
  assert.equal(rules[7].tier, '');
});

test('premium defaults are limited to confirmed grade and keep T0 precedence', () => {
  const regen = { ids: ['life_regen'], observedTier: ['T1'], side: 'Suffix', disabled: false };
  for (const item of [
    { rarity: 'Rare' },
    { rarity: 'Rare', baseGrade: 89 },
    { rarity: 'Magic', baseGrade: 95 },
  ]) {
    const rules = [{ ...regen }];
    selectInitialPriceCheckRules(rules, item);
    assert.equal(rules[0].disabled, false);
  }
  const rareWithNoValuableT1 = [{ ...regen }];
  selectInitialPriceCheckRules(rareWithNoValuableT1, { rarity: 'Rare', baseGrade: 90 });
  assert.equal(rareWithNoValuableT1[0].disabled, true, 'base-only comps remain possible');
  const riven = { ...regen, ids: ['riven95_life'], observedTier: ['≈T0'], disabled: false };
  const top = { ...regen, ids: ['skill_level'], observedTier: ['?T1'], disabled: false };
  selectInitialPriceCheckRules([riven, top], { rarity: 'Rare', baseGrade: 95 });
  assert.equal(riven.exactTier, true);
  assert.equal(top.disabled, true);
});

test('a stale catalog invalidates only modifier filters on the displayed scan', () => {
  const item = { value: { base: 'coat', uid: '' } };
  const mods = { value: [] };
  let reset = 0;
  let invalidated = 0;
  const receive = createScanHandler({
    item,
    mods,
    resolveItem: (data) => data,
    resetForItem: () => reset++,
    invalidateModifierFilters: () => invalidated++,
  });
  const result = {
    kind: 'item',
    base: 'coat',
    uid: '',
    background: true,
    catalogStale: true,
    mods: { '+X Life': ['life'] },
    rolls: { '+X Life': ['120'] },
  };
  receive({ ...result, base: 'other' });
  assert.equal(invalidated, 0);
  receive(result);
  receive(result);
  assert.equal(reset, 0);
  assert.equal(invalidated, 1);
  assert.equal(mods.value[0].vals[0], 120);
  receive({ ...result, background: false, catalogStale: false });
  assert.equal(reset, 1);
});
