import { test } from 'node:test';
import { readFileSync } from 'node:fs';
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
  const page = pinnacleGuide(locations, { installedBuild: 114 });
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
  assert.doesNotMatch(
    pinnacleGuide(locations, { installedBuild: 114 }).paragraphs[0],
    /%|guarantees/,
  );
});

test('uses the Patch 113 random-kill rule offline or over an older installed snapshot', () => {
  const bundled = JSON.parse(
    readFileSync(new URL('../guides/bossLocations.json', import.meta.url)),
  );
  for (const installedBuild of [undefined, 112]) {
    const page = pinnacleGuide(bundled, { installedBuild });
    const [en, ru] = page.paragraphs[0].split('|');
    assert.match(en, /RL 160.*Patch 113 notes.*15%.*guarantees one/);
    assert.match(ru, /патча 113.*15\s?%.*гарантирует/);
    assert.doesNotMatch(page.paragraphs[0], /33%|Catacomb|Катакомб/);
    assert.match(page.paragraphs[4], /Patch 104.*Catacomb Guardians/);
    assert.doesNotMatch(page.paragraphs[4], /15%/);
    assert.ok(page.related.includes('patch-113'));
  }
  assert.ok(
    Object.values(bundled)
      .filter((entry) => entry.fragment)
      .every((entry) => entry.fragmentChance === 0.33),
  );
});
