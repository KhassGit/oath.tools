import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findGuides } from '../guides/catalog.mjs';
import { passiveWikiEntries } from '../guides/passiveWikiEntries.mjs';

const read = (file) => JSON.parse(readFileSync(new URL('../guides/' + file, import.meta.url)));
const nodes = read('passiveWikiNodes.json');
const version = read('passiveStatSourcesVersion.json');

test('offline Wiki search opens the sourced Dawnmarch effect and Block trade-off', () => {
  const entries = passiveWikiEntries(nodes, version);
  const hits = findGuides(entries, '', '', ' dawnMARCH ');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].id, 'passive-radiant_crusade');
  assert.equal(hits[0].group, 'keystones');
  assert.equal(hits[0].passiveRegion, 'Paladin');
  assert.match(hits[0].paragraphs[0], /Every third Holy Slash/);
  assert.deepEqual(hits[0].paragraphs.slice(1), ['-10% to maximum Block.']);
  assert.deepEqual(hits[0].passiveVersion, version);
  assert.deepEqual(findGuides(entries, 'passiveNodes', 'treePassives', 'Dawnmarch'), []);
  assert.equal(findGuides(entries, 'passiveNodes', 'keystones', '').length, 62);
});

test('same region and effect share a result; distinct branches and effects do not', () => {
  const base = { name: 'Cunning', kind: 'Small', region: 'Mage', mods: [['Int', 'Flat', '', 3]] };
  const entries = passiveWikiEntries(
    [
      { ...base, id: 'b' },
      { ...base, id: 'a' },
      { ...base, id: 'c', region: 'Ranger' },
      { ...base, id: 'd', mods: [['Int', 'Flat', '', 5]] },
    ],
    version,
  );
  const hits = findGuides(entries, 'passiveNodes', 'treePassives', 'Cunning Mage');
  assert.deepEqual(
    hits.map((hit) => [hit.id, hit.rows[0][3]]),
    [
      ['passive-a', '3'],
      ['passive-d', '5'],
    ],
  );
  assert.equal(findGuides(entries, 'gems', '', 'Cunning').length, 0);
});

test('rules-v2 official article is not a target for older grouped stat rows', async () => {
  const { passiveSourceTargets } = await import('../guides/passiveWikiEntries.mjs');
  const target = passiveSourceTargets([
    {
      category: 'passiveNodes',
      title: 'Glass Cannon',
      passiveRegion: 'Mage',
      passiveNodeId: 'glass_cannon',
      passiveNodeIds: ['glass_cannon'],
      passiveVersion: { rulesVersion: 2, build: 125, hotfix: 2 },
    },
  ]);
  assert.deepEqual(target(null, 'Glass Cannon', 'Mage'), []);
});
