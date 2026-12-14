import test from 'node:test';
import assert from 'node:assert/strict';
import gear from '../guides/cubeItems.json' with { type: 'json' };
import index from '../guides/gameIndex.json' with { type: 'json' };
import passives from '../guides/passiveStatSources.json' with { type: 'json' };
import {
  buildStackLimitSources,
  isStackLimitStat,
  splitStackLimitGem,
} from '../guides/stackLimitSources.mjs';

const table = (mechanic) => buildStackLimitSources(mechanic, gear, index, passives);

test('Bleeding caps use exact positive BleedStacks values, not damage or a zero-valued draft', () => {
  const sources = table('bleed');
  assert.equal(sources.group, 'stackLimits');
  assert.deepEqual(
    sources.rows.map((row) => row[0]),
    ['Veinwrit Grips', 'Twinscar', 'The Penitent Knuckle', 'Crimson Petal Blades'],
  );
  assert.match(sources.rows[0][2], /up to 5 more times.*65% less/);
  assert.equal(sources.targets.get(sources.rows[0]), 'unique-veinwrit_grips');
  assert.equal(sources.targetGroups.get(sources.rows[0]), 'uniqueItems');
  assert.equal(isStackLimitStat('bleed', 'BleedDamage'), false);
  assert.equal(isStackLimitStat('bleed', 'BleedChance'), false);
});

test('Ignite, Shock and Fortify have independent exact stack sources', () => {
  const ignite = table('ignite');
  assert.equal(ignite.rows.length, 5);
  const mantle = ignite.rows.find((row) => ignite.targets.get(row) === 'unique-pyrewardens_mantle');
  assert.match(mantle[2], /2 more on each enemy/);
  assert.doesNotMatch(mantle[2], /3 more on each enemy/);
  assert(ignite.rows.some(([name, , mod]) => name === 'Oath of Many Fires' && mod === '+1 · Mage'));
  assert(!ignite.rows.some(([name]) => name === 'Kindled Flesh'));
  assert.equal(isStackLimitStat('ignite', 'Feed85Crit_IgniteStacks'), false);
  assert(!ignite.rows.some(([name]) => name === 'Litany of Dawn'));

  const shock = table('shock');
  assert.equal(shock.rows.length, 6);
  const support = shock.rows.find((row) => shock.targets.get(row) === 'living_storm');
  assert.equal(shock.targetGroups.get(support), 'support');
  assert.match(support[2], /2 more Shocks on an enemy \(3 in all\)/);
  assert.match(support[2], /Minion skills: half strength/);
  assert.doesNotMatch(support[2], /chance to Shock/);
  const fortify = table('fortify');
  assert.equal(fortify.rows.length, 6);
  assert(
    fortify.rows.some(
      ([name, , mod]) =>
        name === "The Oathkeeper's Stand" && /\+5 to maximum Fortified stacks/.test(mod),
    ),
  );
});

test('ordinary modifiers stay searchable and mechanics without a known cap get no table', () => {
  for (const mechanic of ['poison', 'chill', 'freeze']) assert.equal(table(mechanic), null);
  const support = index.supports.find(({ id }) => id === 'living_storm');
  assert.match(splitStackLimitGem('shock', support).other, /\+25% chance to Shock/);
  assert.doesNotMatch(splitStackLimitGem('shock', support).other, /2 more Shocks/);
  assert.equal(splitStackLimitGem('lightning', support).other, support.desc);
  assert.equal(
    splitStackLimitGem('shock', { ...support, desc: 'A new unrelated description.' }).limit,
    undefined,
  );
});

test('the offline catalog uses reviewed 114 base rolls for both changed chests', () => {
  const values = (id, stat) => {
    const item = gear.uniques.find((row) => row.id === id);
    const line = item.lines.find((row) => row.key[0] === stat);
    return [line.lo, line.hi];
  };
  assert.deepEqual(values('pyrewardens_mantle', 'IgniteStacks'), [2, 2]);
  assert.deepEqual(values('pyrewardens_mantle', 'Life'), [55, 85]);
  assert.deepEqual(values('the_unyielding_vow', 'ArmourMore'), [0.5, 0.7]);
  assert.deepEqual(values('the_unyielding_vow', 'Life'), [100, 125]);
  assert.deepEqual(values('the_unyielding_vow', 'FortifyEffect'), [7, 10]);
});
