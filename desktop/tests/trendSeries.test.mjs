import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detailTrendPoints,
  selectTrendUnit,
  uniqueVariantTrendRow,
} from '../pricecheck/trendSeries.mjs';

const older = { date: '2026-12-04T23:16:00Z', price: 1 };
const newer = { date: '2026-12-05T04:26:00Z', price: 14 };
const shield = ['ash_shield_15', 'u200_thunderstead_shield', 'Unique', 'OffHand'];
const series = { rivenstone: [older], gloomsilver: [newer] };

test('shows newest available Shield series but allows explicit Rivenstone selection', () => {
  assert.equal(selectTrendUnit('rivenstone', '', series), 'gloomsilver');
  assert.equal(selectTrendUnit('rivenstone', 'rivenstone', series), 'rivenstone');
  assert.equal(
    selectTrendUnit('rivenstone', '', { rivenstone: [newer], gloomsilver: [newer] }),
    'rivenstone',
  );
  assert.equal(selectTrendUnit('gloomsilver', '', { rivenstone: [newer] }), 'gloomsilver');
});

test('full Market card gets the exact historic currency even without a current listing or slot', () => {
  const points = [[Date.parse(newer.date) / 86400000, 14, 14, 1]];
  const history = new Map([
    [JSON.stringify([...shield, 'gloomsilver']), points],
    [JSON.stringify([...shield, 'rivenstone']), [[Date.parse(older.date) / 86400000, 1, 1, 1]]],
  ]);
  assert.equal(detailTrendPoints(history, [...shield.slice(0, 3), '', 'gloomsilver']), points);
  assert.deepEqual(
    detailTrendPoints(history, [...shield.slice(0, 3), 'WrongSlot', 'gloomsilver']),
    [],
  );
  history.set(JSON.stringify([...shield.slice(0, 3), 'AnotherSlot', 'gloomsilver']), points);
  assert.deepEqual(detailTrendPoints(history, [...shield.slice(0, 3), '', 'gloomsilver']), []);
});

test('exact item trends split observed standard and Emberforged prices', () => {
  const snapshot = {
    rows: [
      ['cinderstone_ring', 'u200_pyreheart_signet', 'Unique', 'Ring', 'gloomsilver', 18, 4, 17],
    ],
    uniqueVariantRows: [
      ['cinderstone_ring', 'u200_pyreheart_signet', 0, 'gloomsilver', 17.5, 4, 16, 1],
      ['cinderstone_ring', 'u200_pyreheart_signet', 2, 'gloomsilver', 102, 102, 1, 1],
      ['other_ring', 'u200_pyreheart_signet', 2, 'gloomsilver', 50, 50, 6, 1],
    ],
  };
  const lookup = (source, forge, coin = 'gloomsilver') =>
    uniqueVariantTrendRow(source, 'cinderstone_ring', 'u200_pyreheart_signet', forge, coin);
  assert.deepEqual(lookup(snapshot, 0).slice(5), [17.5, 4, 16]);
  assert.deepEqual(lookup(snapshot, 2).slice(5), [102, 102, 1]);
  assert.equal(lookup(snapshot, 2, 'rivenstone'), undefined);
  assert.equal(lookup(snapshot, '2'), undefined);
  assert.equal(lookup({ rows: snapshot.rows }, 2), undefined);
  assert.equal(lookup({ capped: true, uniqueVariantRows: [] }, 2), undefined);
  assert.equal(lookup({ capped: false, uniqueVariantRows: [] }, 2), undefined);
  assert.equal(lookup({ uniqueVariantRows: [snapshot.uniqueVariantRows[2]] }, 2), undefined);
});
