import test from 'node:test';
import assert from 'node:assert/strict';
import bundled from '../guides/dropCatalog.json' with { type: 'json' };
import { namedDropExamples } from '../guides/namedDropExamples.mjs';

test('named drop examples use the catalog that supplied the Wiki tables', () => {
  const [bundledEn, bundledRu] = namedDropExamples(bundled).split('|');
  assert.match(bundledEn, /Last Jarl at RL 170\+; current chance not confirmed/);
  assert.match(bundledRu, /1\/4400 .*Riven Guardian на Riven Tier 50\+/);

  const installed = structuredClone(bundled);
  const aegis = installed.find((row) => row.id === 'u200_aegis_of_the_unbowed_saint');
  const pebble = installed.find((row) => row.id === 'u200_mardoths_last_pebble');
  aegis.rates[0].oneIn = 40;
  pebble.rates[0].oneIn = 6600;
  const [en, ru] = namedDropExamples(installed).split('|');
  assert.match(en, /Last Jarl at RL 170\+; current chance not confirmed/);
  assert.doesNotMatch(en, /1\/40\b/);
  assert.match(ru, /1\/6600 \(0,01515\s?%\).*Riven Guardian на Riven Tier 50\+/);
  assert.doesNotMatch(en + ru, /1\/(150|4400)\b/);
});

test('named drop examples do not guess missing drop rates', () => {
  const aegis = { id: 'u200_aegis_of_the_unbowed_saint', group: 'Unique' };
  assert.doesNotMatch(namedDropExamples([]), /1\/\d/);
  assert.doesNotMatch(namedDropExamples([aegis]), /1\/\d/);
  assert.doesNotMatch(namedDropExamples([{ ...aegis, rates: [null] }]), /1\/\d/);
});
