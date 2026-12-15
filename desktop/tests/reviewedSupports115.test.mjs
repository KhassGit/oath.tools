import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { findGuides } from '../guides/catalog.mjs';
import { applyWikiDiscovery } from '../guides/wikiDiscovery.mjs';

const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('../guides/reviewedSupports.mjs', import.meta.url))],
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
});
const { wikiSupportEntries } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
);
const bundled = JSON.parse(
  await readFile(new URL('../guides/gameIndex.json', import.meta.url), 'utf8'),
).supports;
const expected = new Map([
  ['focused_volley', /Each arrow after the first deals 35%.*8% less damage/],
  ['multiple_totems', /8% less damage.*each past the first adds 50%/],
  [
    'vicious_projectiles',
    /18% more Physical damage with projectiles.*converted damage gains nothing/,
  ],
  ['killer_instinct', /\+5% base critical strike chance.*\+30% Critical Strike Multiplier/],
  ['stormhound_pact', /110% of that hit as Lightning damage/],
  ['maim', /\(not Bleed\).*Penetrates 20% Physical Damage Reduction/],
]);

test('offline Patch 115 support cards update exact descriptions and preserve eligibility', () => {
  const entries = wikiSupportEntries(bundled, undefined);
  for (const [id, content] of expected) {
    const original = bundled.find((entry) => entry.id === id);
    const card = entries.find((entry) => entry.id === id);
    assert.ok(original && card, id);
    assert.match(card.desc.split('|')[0], content, id);
    assert.equal(card.desc.split('|').filter(Boolean).length, 4, id);
    assert.match(card.supportSourceLabel, /^Patch 115 support reference/);
    assert.deepEqual(card.tags, original.tags);
    assert.deepEqual(card.stats, original.stats);
  }
  assert.match(entries.find(({ id }) => id === 'orbit').supportSourceLabel, /^Patch 114/);
  const cards = entries.map((entry) => ({ ...entry, category: 'gems', title: entry.name }));
  applyWikiDiscovery(cards);
  for (const name of ['Barbed Shots', 'Vicious Projectiles']) {
    assert.equal(findGuides(cards, 'gems', '', name)[0]?.id, 'vicious_projectiles');
  }
});

test('accepted installed catalogs remain authoritative even when their revision differs', () => {
  const fixture = [...expected.keys()].map((id) => ({
    id,
    name: 'Installed title: ' + id,
    desc: 'Installed description: ' + id,
    tags: ['Installed'],
    stats: { Level: 999 },
  }));
  for (const build of [114, 115, 116]) {
    const cards = wikiSupportEntries(fixture, build);
    assert.equal(cards.length, fixture.length);
    for (const [index, original] of fixture.entries()) {
      const { supportSourceLabel, ...card } = cards[index];
      assert.deepEqual(card, original);
      assert.match(supportSourceLabel, new RegExp('^Installed game · Build ' + build));
    }
  }
});
