import test from 'node:test';
import assert from 'node:assert/strict';
import { effectScope, nextTick, ref } from 'vue';
import {
  compareGearValues,
  datedUniqueQuote,
  gearKey,
  gearMedians,
  itemGearKey,
  selectGearMarket,
  useLadderValues,
} from '../pricecheck/useLadderValues.mjs';

test('ladder gear values keep variants separate and require a conversion quote', () => {
  const snapshot = {
    today: {
      time: '2026-11-30',
      rows: [
        ['ring', 'x', 'Unique', 'Ring', 'gloomsilver', 200, 100, 8],
        ['ring', 'x_primal', 'Unique', 'Ring', 'rivenstone', 34, 10, 1],
      ],
    },
  };
  const prices = gearMedians(snapshot, { rivenstone: { rate: 100 } });
  assert.deepEqual(
    [...prices.values()].map((p) => p.value),
    [2, 34],
  );
  assert.equal(gearMedians(snapshot, {}).size, 1);
});

test('value ordering ranks every hero before pagination and leaves missing prices last', () => {
  const heroes = Array.from({ length: 105 }, (_, i) => ({ hero: String(i), rank: i + 1 }));
  const values = Object.fromEntries(
    heroes.slice(1).map((h) => [h.hero, { count: 1, value: h.rank }]),
  );
  const sorted = (ascending) =>
    [...heroes].sort((a, b) => compareGearValues(a, b, values, ascending));
  assert.equal(sorted(false)[0].rank, 105);
  assert.equal(sorted(true)[0].rank, 2);
  assert.equal(sorted(true).at(-1).rank, 1);
});

const at = (hours) => new Date(Date.UTC(2026, 11, 6, hours)).toISOString();
const now = Date.parse(at(5));
const medianRow = (id, value) => ['ring', id, 'Unique', 'Ring', 'gloomsilver', value, value, 2];
const saved = { time: at(4), exchange: { rivenstone: 50 }, rows: [medianRow('a', 150)] };
const price = (quote, uid = 'a') => quote.prices.get(gearKey(['Ring', uid, 'Unique']))?.value;

test('saved Ladder prices use the rate from that same observation without the scanner rate', () => {
  const snapshot = selectGearMarket(null, { saved }, { rivenstone: { rate: 100 } }, now);
  assert.equal(price(snapshot), 3);
  assert.equal(snapshot.saved, true);
  assert.equal(snapshot.time, saved.time);
  assert.equal(price(snapshot, 'a_primal'), undefined);
});

test('same-time public rate restores the fresh scan without borrowing from a different time', () => {
  const scanner = { time: saved.time, source: 'scanner', rows: [medianRow('a', 250)] };
  assert.equal(price(selectGearMarket(scanner, { saved }, {}, now)), 5);
  const old = { ...saved, time: at(2) };
  const last = selectGearMarket(scanner, { old }, {}, now);
  assert.equal(price(last), 3);
  assert.equal(last.time, at(2));
  assert.equal(last.delayed, true);
});

test('a newer confirmed empty observation is not bypassed and a future observation is rejected', () => {
  const blank = { time: at(5), source: 'scanner', rows: [], capped: true };
  const snapshot = selectGearMarket(blank, { saved }, {}, now);
  assert.equal(snapshot.prices.size, 0);
  assert.equal(snapshot.capped, true);
  assert.equal(snapshot.saved, false);
  assert.equal(selectGearMarket({ ...blank, time: at(6) }, { saved }, {}, now).time, at(4));
  assert.equal(selectGearMarket(null, { future: { ...saved, time: at(6) } }, {}, now), null);
});

test('known-complete same-generation Ladder quotes keep their prices and label unknown honestly', () => {
  const complete = { ...saved, capped: false };
  const scanner = { ...saved, rows: [], source: 'scanner', capped: true };
  assert.equal(price(selectGearMarket(scanner, { complete }, {}, now)), 3);
  assert.equal(price(selectGearMarket({ ...scanner, capped: null }, { complete }, {}, now)), 3);
  assert.equal(selectGearMarket(scanner, { complete }, {}, now).saved, true);
  assert.equal(selectGearMarket({ ...scanner, capped: false }, { saved }, {}, now).prices.size, 0);
  assert.equal(selectGearMarket({ ...scanner, capped: null }, {}, {}, now).capped, null);
});

test('current and saved quotes do not lend a regular price to an Emberforged unique', () => {
  const normal = { base: 'Onyx', unique: 'Lantern', rarity: 'Unique', forged: 0 };
  const emberforged = { ...normal, forged: 2 };
  const unknown = { ...normal, forged: null };
  const archive = {
    time: at(4),
    exchange: { rivenstone: 50 },
    rows: [['onyx', 'lantern', 'Unique', 'Amulet', 'rivenstone', 55, 2, 4]],
    uniqueVariantRows: [
      ['onyx', 'lantern', 0, 'gloomsilver', 100, 100, 2, 2],
      ['onyx', 'lantern', 2, 'gloomsilver', 5000, 5000, 1, 1],
    ],
  };
  const scanner = { time: archive.time, rows: archive.rows, source: 'scanner' };
  const selected = selectGearMarket(scanner, { archive }, {}, now);
  assert.equal(selected.prices.get(itemGearKey(normal)).value, 2);
  assert.equal(selected.prices.get(itemGearKey(emberforged)).value, 100);
  assert.equal(selected.prices.get(itemGearKey(unknown)).unknownVariant, true);
  const empty = selectGearMarket({ ...scanner, rows: [] }, { archive }, {}, now);
  assert.equal(empty.prices.size, 0);

  const noEmberforged = { ...archive, uniqueVariantRows: archive.uniqueVariantRows.slice(0, 1) };
  assert.equal(gearMedians({ noEmberforged }).has(itemGearKey(emberforged)), false);
  assert.equal(datedUniqueQuote({ [archive.time]: noEmberforged }, emberforged, now), undefined);
  assert.equal(datedUniqueQuote({ [archive.time]: archive }, emberforged, now).approx, 5000);
  assert.equal(datedUniqueQuote({ [archive.time]: archive }, unknown, now), undefined);
  assert.equal(
    gearMedians({ legacy: { ...archive, uniqueVariantRows: undefined } }).has(itemGearKey(normal)),
    false,
  );
});

const drain = async () => {
  await nextTick();
  await new Promise(setImmediate);
};
const exampleRow = {
  hero: 'example',
  build: 'builds/am3-sc-trade/necromancer/abc.json',
  updated_at: '2026-12-14T08:03:00Z',
  has_build: true,
};
const liveRing = { base: 'ring', unique: 'live', rarity: 'Unique', forged: 0 };
const archiveRing = { base: 'ring', unique: 'archive', rarity: 'Unique', forged: 2 };
const market = () => ({
  prices: new Map([
    [itemGearKey(liveRing), { value: 100 }],
    [itemGearKey(archiveRing), { value: 30 }],
  ]),
});

test('same-path Wayback uses embedded historical gear and never falls back to Latest', async (t) => {
  const scope = effectScope();
  t.after(() => scope.stop());
  const heroes = ref([exampleRow]);
  const generation = ref('am3-sc/latest/1');
  let requests = 0;
  const values = scope.run(() =>
    useLadderValues(
      heroes,
      heroes,
      market,
      async () => {
        requests++;
        return { build: { items: [liveRing] } };
      },
      generation,
    ),
  );
  await drain();
  assert.equal(values.value.example.value, 100);

  heroes.value = [
    {
      ...exampleRow,
      gear_keys: [['ring', 'archive', 'Unique']],
      gear_forge: [2],
    },
  ];
  generation.value = null;
  await drain();
  assert.equal(values.value.example.value, 30);
  assert.equal(values.value.example.count, 1);

  heroes.value = [exampleRow];
  await drain();
  assert.equal(values.value.example.count, 0);
  assert.equal(requests, 1);
});

test('late Latest responses cannot populate a new generation for the same public path', async (t) => {
  const scope = effectScope();
  t.after(() => scope.stop());
  const heroes = ref([exampleRow]);
  const generation = ref('am3-sc/latest/1');
  const pending = [];
  const values = scope.run(() =>
    useLadderValues(
      heroes,
      heroes,
      market,
      () =>
        new Promise((resolve) => {
          pending.push(resolve);
        }),
      generation,
    ),
  );
  assert.equal(pending.length, 1);
  generation.value = 'am3-sc/latest/2';
  await nextTick();
  assert.equal(pending.length, 2);
  pending[1]({ build: { items: [archiveRing] } });
  await drain();
  pending[0]({ build: { items: [liveRing] } });
  await drain();
  assert.equal(values.value.example.value, 30);
});
