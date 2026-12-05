import test from 'node:test';
import assert from 'node:assert/strict';
import { detailTrendPoints, selectTrendUnit } from '../pricecheck/trendSeries.mjs';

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
