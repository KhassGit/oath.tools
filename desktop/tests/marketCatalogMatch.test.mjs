import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { exactNoOfferMatch, offerAbsence, quoteAbsenceLabel } from '../marketCatalogMatch.mjs';

const boots = [
  'chain_boots_7',
  'oathborn_stride_of_the_first_oath',
  'Unique',
  'Boots',
  'gloomsilver',
  null,
  null,
  0,
];
const name = 'Stride of the First Oath';

test('an exact catalog item without offers can remain visible', () => {
  assert.equal(exactNoOfferMatch(boots, ' STRIDE OF THE FIRST OATH  ', name), true);
  assert.equal(exactNoOfferMatch(boots, boots[1], name), true);
  assert.equal(exactNoOfferMatch(boots, boots[0], name), false);
  assert.equal(exactNoOfferMatch(boots, 'first oath', name), false);
  assert.equal(exactNoOfferMatch(boots, 'other boots', name), false);
  assert.equal(exactNoOfferMatch(boots, '', name), false);
});

test('one listing or an observed price is not the no-offer fallback', () => {
  const one = boots.slice();
  one[7] = 1;
  assert.equal(exactNoOfferMatch(one, name, name), false);
  one[7] = 0;
  one[5] = 1;
  assert.equal(exactNoOfferMatch(one, name, name), false);
});

test('unavailable, capped and complete quote sources describe different evidence', () => {
  const date = Date.parse('2026-12-05T05:30:00Z');
  assert.equal(offerAbsence(NaN, false), 'unavailable');
  assert.equal(offerAbsence(0, false), 'unavailable');
  assert.equal(offerAbsence(date, true), 'sample');
  assert.equal(quoteAbsenceLabel(date, true), 'Нет цен в выборке');
  assert.equal(offerAbsence(date, false), 'snapshot');
  assert.equal(quoteAbsenceLabel(date, false), 'Нет цен в снимке');
  assert.equal(quoteAbsenceLabel(NaN, false), 'Данные о предложениях недоступны');
  for (const capped of [null, undefined, 'false', 0]) {
    assert.equal(offerAbsence(date, capped), 'unknown');
    assert.equal(quoteAbsenceLabel(date, capped), 'Нет цен; полнота данных неизвестна');
  }
});

test('AM3 Windwhisper has prices in other currencies without a Gloomsilver quote', () => {
  // Public SC Trade observation at 12:11 UTC, commit 730a845 (trimmed to this unique).
  const time = Date.parse('2026-12-15T12:11:00.572132+00:00');
  const item = ['hunters_quiver', 'windwhisper', 'Unique', 'OffHand'];
  const quoted = [
    [...item, 'gold', 10000, 10000, 1, 1],
    [...item, 'oathsteel', 3, 2, 4, 1],
  ];
  const placeholder = [...item, 'gloomsilver', null, null, 0];
  assert.ok(quoted.every((row) => !exactNoOfferMatch(row, 'Windwhisper', 'Windwhisper')));
  assert.equal(exactNoOfferMatch(placeholder, 'Windwhisper', 'Windwhisper'), true);
  assert.equal(quoteAbsenceLabel(time, false), 'Нет цен в снимке');

  const source = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
  // Both entry points show the quote bucket, not the Rivenstone display alias.
  assert.match(source('Economy.vue'), /currency\.value === 'rivenstone' \? 'gloomsilver'/);
  assert.match(source('Economy.vue'), /coinName\(r\[4\]\) \}\} · \{\{ t\(noQuoteText\)/);
  assert.match(
    source('MarketItemCard.vue'),
    /coinName\(row\[4\]\) \}\} ·\s+\{\{ t\(quoteAbsenceLabel/,
  );
  for (const capped of [true, false, null]) {
    const label = quoteAbsenceLabel(time, capped);
    const line = source('locale.js')
      .split('\n')
      .find((entry) => entry.startsWith(label + '|'));
    assert.equal(line?.split('|').filter(Boolean).length, 4);
  }
});
