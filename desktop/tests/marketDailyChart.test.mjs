import assert from 'node:assert/strict';
import test from 'node:test';
import {
  dailyCarryPath,
  dailyMarketChart,
  dailyMarketDates,
  dailyMarketPeriod,
  dailyMedianChange,
  marketChartDayBounds,
  marketChartDayLabel,
  marketCurve,
  marketDay,
  marketSnapshotUtcLabel,
} from '../marketDailyChart.mjs';

const utc = (day, time = '16:00:00') => `2026-12-${String(day).padStart(2, '0')}T${time}Z`;
const row = (day, price, count = 6) => [marketDay(utc(day)), price, price - 1, count];

test('choose the latest league snapshot on each UTC day; earlier quotes do not replace it', () => {
  const earlier = utc(3, '09:00:00');
  const latest = utc(3);
  assert.deepEqual(dailyMarketDates([latest, earlier, utc(2)]), [utc(2), latest]);
  const points = [row(2, 15), [marketDay(earlier), 20, 13, 9]];
  const chart = dailyMarketChart([utc(2), latest, earlier], points);
  assert.deepEqual(chart.at(-1), [
    Math.floor(marketDay(latest)),
    15,
    14,
    null,
    { state: 'carried' },
  ]);
});

test('seven UTC days preserve the oldest date even before the anchor hour', () => {
  const samples = [utc(1), utc(2, '03:00:00'), utc(8, '05:00:00'), utc(8, '23:00:00')];
  assert.deepEqual(
    dailyMarketPeriod(samples, 7, Date.parse(utc(8, '18:00:00')), false),
    samples.slice(1, 3),
  );
  assert.deepEqual(dailyMarketPeriod(samples, 7, Date.parse(utc(15)), true), [
    samples[1],
    samples[3],
  ]);
});

test('missing dates carry only after an actual quote and stop at an observed empty day', () => {
  const dates = [utc(1), utc(3), utc(5), utc(7), utc(8), utc(10)];
  const chart = dailyMarketChart(dates, [
    row(3, 92),
    [marketDay(utc(5)), null, null, 2],
    row(7, 85),
    row(8, 24, 0),
    row(10, 78),
  ]);
  assert.deepEqual(
    chart.map((p) => Math.floor(p[0]) - Math.floor(marketDay(utc(1))) + 1),
    [3, 4, 5, 7, 8, 10],
  );
  assert.deepEqual(chart[1], [Math.floor(marketDay(utc(4))), 92, 91, null, { state: 'carried' }]);
  assert.deepEqual(chart[2], [
    marketDay(utc(5)),
    null,
    null,
    null,
    { state: 'invalid', sourceTime: utc(5) },
  ]);
  assert.equal(chart[4][4].state, 'empty');
  assert.equal(chart[5][4].sourceTime, utc(10));
});

test('a dashed gap is horizontal with a step only on the next observed date', () => {
  const p = (day, y, state) => ({ x: day * 10, y, day, state });
  assert.equal(dailyCarryPath([p(1, 15), p(2, 15, 'carried'), p(3, 30)]), 'M10 15 H20 H30 V30');
  assert.equal(
    dailyCarryPath([p(1, 15), p(2, 15, 'carried'), p(3, null, 'empty'), p(4, 30)]),
    'M10 15 H20',
  );
});

test('the smooth Bezier controls never exceed or double back between adjacent prices', () => {
  const pts = [3, 18, 19, 1, 1, 61, 58].map((y, x) => ({ x: x * 10, y }));
  const curves = marketCurve(pts, 'y', true).split(' C').slice(1);
  assert.equal(curves.length, pts.length - 1);
  curves.forEach((s, i) => {
    const [, y1, , y2, , y3] = s.split(' ').map(Number);
    const y0 = pts[i].y;
    assert.equal(y3, pts[i + 1].y);
    if (y3 >= y0) assert.ok(y0 <= y1 && y1 <= y2 && y2 <= y3);
    else assert.ok(y0 >= y1 && y1 >= y2 && y2 >= y3);
  });
});

test('live-only trailing dates are carried without changing archived or known empty periods', () => {
  const dates = [utc(4)];
  const quoted = [row(4, 17)];
  const end = Date.parse(utc(6));
  const live = dailyMarketChart(dates, quoted, undefined, end);
  assert.deepEqual(
    live.map((point) => [Math.floor(point[0]), point[1], point[3], point[4].state]),
    [
      [Math.floor(marketDay(utc(4))), 17, 6, undefined],
      [Math.floor(marketDay(utc(5))), 17, null, 'carried'],
      [Math.floor(marketDay(utc(6))), 17, null, 'carried'],
    ],
  );
  assert.equal(dailyMarketChart(dates, quoted).length, 1);
  assert.deepEqual(dailyMarketChart(dates, [row(4, 17, 0)], undefined, end), []);
  assert.deepEqual(dailyMarketChart(dates, [], undefined, end), []);
});

test('day-window change uses only observed nonempty medians displayed in the curve', () => {
  const older = '2026-11-29T20:00:00Z';
  const first = '2026-11-30T23:00:00Z';
  const last = utc(6, '11:00:00');
  const dates = dailyMarketPeriod([older, first, last], 7, Date.parse(utc(6)), false);
  assert.deepEqual(dates, [first, last]);
  const chart = dailyMarketChart(dates, [
    [marketDay(older), 50, 40, 4],
    [marketDay(first), 100, 95, 4],
    [marketDay(last), 100, 98, 3],
  ]);
  assert.equal(dailyMedianChange(chart), 0);
  assert.equal(dailyMedianChange([row(4, 17), row(6, 25, 0)]), null);
  assert.equal(dailyMedianChange([row(4, 20, 0), row(5, 25), row(6, 50)]), 100);
});

test('axis dates follow the plotted end when later days carry the last real price', () => {
  const date = utc(5);
  const chart = dailyMarketChart([date], [row(5, 8)], undefined, Date.parse(utc(7)));
  const [first, last] = marketChartDayBounds(chart);
  assert.equal(marketChartDayLabel(first, 'en-US'), 'Dec 5');
  assert.equal(marketChartDayLabel(last, 'en-US'), 'Dec 7');
  assert.equal(chart.at(-1)[4].state, 'carried');
});

test('labels use the UTC day even near local midnight and retain full year on demand', () => {
  const beforeUtcMidnight = marketDay('2026-12-05T00:15:00+03:00');
  const afterUtcMidnight = marketDay('2026-12-05T00:15:00Z');
  assert.equal(marketChartDayLabel(beforeUtcMidnight, 'en-US'), 'Dec 4');
  assert.equal(marketChartDayLabel(afterUtcMidnight, 'en-US', true), 'Dec 5, 2026');
  assert.equal(marketChartDayLabel(undefined, 'en-US'), '');
});

test('snapshot labels normalize an offset while keeping the original fractional precision', () => {
  assert.equal(
    marketSnapshotUtcLabel('2026-12-05T00:15:00.123456+03:00', NaN),
    '2026-12-04 21:15:00.123456 UTC',
  );
  assert.equal(marketSnapshotUtcLabel('2026-12-05T12:15:00Z', NaN), '2026-12-05 12:15:00 UTC');
});
