import assert from 'node:assert/strict';
import test from 'node:test';
import { exactNoOfferMatch, offerAbsence, offerAbsenceLabel } from '../marketCatalogMatch.mjs';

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
  assert.equal(offerAbsence(date, false), 'snapshot');
  for (const capped of [null, undefined, 'false', 0]) {
    assert.equal(offerAbsence(date, capped), 'unknown');
    assert.equal(offerAbsenceLabel(date, capped), 'Полнота списка предложений неизвестна');
  }
});
