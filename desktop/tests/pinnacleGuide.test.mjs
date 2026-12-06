import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pinnacleGuide, updatePinnacleLessons } from '../guides/pinnacleGuide.mjs';

test('new installed patch changes the displayed unlock, level, odds and Atlas numbers', () => {
  const locations = {
    Boss: {
      alias: 'Boss',
      land: 'Land',
      fragment: 'Fragment',
      need: 4,
      unlock: 175,
      fragmentLevel: 165,
      fragmentChance: 0.335,
      fragmentEvery: 6,
      fragmentMilestoneFirst: true,
      atlasPinnacle: [{ name: 'Node', effects: [['GuardRolls', 2]] }],
    },
  };
  const page = pinnacleGuide(locations);
  assert.match(page.paragraphs[0], /RL 165.*33\.5%.*divisible by 6/);
  assert.match(page.paragraphs[0], /33,5\s?%/);
  assert.doesNotMatch(page.paragraphs[0], /Catacomb|Катакомб|RL 160/);
  assert.match(page.paragraphs[4], /Patch 104.*Catacomb Guardians.*RL 160/);
  assert.match(page.paragraphs[1], /RL 175.*4 fragments/);
  assert.equal(page.damageTables[1].rows[0][1].split('|')[0], '+2 extra loot roll(s)');
  const rows = updatePinnacleLessons(
    [
      ['RL 140 · Pinnacle Fragments', 'old'],
      ['RL 170 · The Pinnacle', 'old'],
    ],
    locations,
  );
  assert.deepEqual(
    rows.map(([label]) => label),
    ['RL 165 · Pinnacle Fragments', 'RL 175 · The Pinnacle'],
  );
  delete locations.Boss.fragmentChance;
  delete locations.Boss.fragmentMilestoneFirst;
  assert.doesNotMatch(pinnacleGuide(locations).paragraphs[0], /%|guarantees/);
});
