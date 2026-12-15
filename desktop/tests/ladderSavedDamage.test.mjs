import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ladderSavedDamage } from '../ladderSavedDamage.mjs';

test('normalizes saved recent damage to its total, preserving raw amounts and order', () => {
  const format = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 1 });
  const rows = ladderSavedDamage({ death_coil: 24, unholy_void: 38, drain_life: 37 });
  assert.deepEqual(
    rows.map(({ id, value, share }) => [id, value, format.format(share)]),
    [
      ['unholy_void', 38, '38.4%'],
      ['drain_life', 37, '37.4%'],
      ['death_coil', 24, '24.2%'],
    ],
  );
});

test('excludes invalid amounts and presents a lone skill as 100 percent', () => {
  assert.deepEqual(
    ladderSavedDamage({ neg: -1, zero: 0, inf: Infinity, str: '100', bad: NaN, skill: 15 }),
    [{ id: 'skill', value: 15, share: 1 }],
  );
  for (const invalid of [null, [], 'x', { zero: 0 }]) {
    assert.deepEqual(ladderSavedDamage(invalid), []);
  }
  assert.deepEqual(
    ladderSavedDamage({ a: Number.MAX_VALUE, b: Number.MAX_VALUE }).map(({ share }) => share),
    [0.5, 0.5],
  );
});

test('profile meters use the Ladder names, with localized share and exact raw amount', () => {
  const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
  const vue = read('Ladder.vue');
  const art = JSON.parse(read('ladderArt.json'));
  assert.equal(art.names.power_shot, 'Piercing Shot');
  assert.equal(art.names.summon_bone_golem, 'Grave Golem');
  assert.match(vue, /const label = \(id\) => art\.names\[id\] \|\| pretty\(id\)/);
  assert.match(
    vue,
    /max="1"\s+:value="share"\s+:aria-label="label\(id\)"\s+:aria-valuetext="damageShareFormat\.format\(share\)"/,
  );
  assert.match(vue, /:title="value\.toLocaleString\(locale\)"/);
  assert.match(vue, /Intl\.NumberFormat\(locale\.value, \{ style: 'percent'/);
  const help = read('locale.js')
    .split('\n')
    .find((line) => line.startsWith('Доля от общего урона в сохранённом профиле.'));
  assert.equal(help.split('|').filter(Boolean).length, 4);
});
