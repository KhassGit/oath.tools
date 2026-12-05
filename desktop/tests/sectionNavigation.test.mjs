import assert from 'node:assert/strict';
import test from 'node:test';
import { homeSections, topSections } from '../sectionNavigation.js';

test('top navigation contains every Home destination exactly once', () => {
  const keys = (entries) => entries.map(([id]) => id);
  const home = keys(homeSections);
  const top = keys(topSections);
  assert.deepEqual(top, ['home', ...home]);
  assert.equal(new Set(top).size, top.length);
  for (const id of ['favorites', 'bosses', 'game-patches']) assert.ok(home.includes(id));
});
