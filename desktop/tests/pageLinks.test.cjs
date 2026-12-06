const test = require('node:test');
const assert = require('node:assert/strict');
const { formatPageLink, parsePageLink } = require('../personal/pageLinks.cjs');

test('public page links preserve section, article, item, league and capture identity', () => {
  for (const route of [
    { section: 'home' },
    { section: 'guides', mode: 'database', category: 'gems', group: 'active', id: 'blade_vortex' },
    { section: 'market', league: 'am2-sc-trade', base: 'prismatic_ring', rarity: 'Rare' },
    {
      section: 'market',
      league: 'am2-sc-trade',
      view: 'wayback',
      snapshot: '20261206T032601427999Z',
    },
    {
      section: 'ladder',
      league: 'am2-sc-trade',
      hero: 'b2957129b2957129',
      snapshot: 'a'.repeat(40),
      time: '2026-12-05T22:28:01.082Z',
    },
    { section: 'search', base: 'dwarven_rune', rarity: 'Rare' },
  ]) {
    const link = formatPageLink(route);
    assert.ok(link);
    assert.deepEqual(parsePageLink(link), route);
  }
});

test('rejects unknown pages, ambiguous parameters and links without exact scope', () => {
  for (const link of [
    'oathtools://view/settings',
    'oathtools://view/market?base=ring&base=amulet',
    'oathtools://view/market?launch=other',
    'oathtools://view/market?unique=ring',
    'oathtools://view/ladder?snapshot=' + 'a'.repeat(40),
    'oathtools://view/ladder?hero=other',
    'oathtools://view/ladder?time=2026-12-05T22%3A28%3A01Z',
    'oathtools://view/guides#ignored',
    'oathtools://view/market/../home',
    'oathtools://view/market?base=%2F',
  ])
    assert.equal(parsePageLink(link), null, link);
  assert.equal(formatPageLink({ section: 'personal', stats: 'private' }), null);
});
