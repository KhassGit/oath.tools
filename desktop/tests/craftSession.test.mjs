import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { craftStep, freshItem, gearOps, cubeOps } from '../guides/craftSession.mjs';
const catalog = (name) =>
  JSON.parse(readFileSync(new URL('../guides/' + name + '.json', import.meta.url)));
const forge = catalog('forgeReference').recipes;
const { bases } = catalog('cubeItems');
const base = bases.find((b) => b.id === 'silk_helm_4');
const socket = {
  ...forge.find((r) => r.id === 'forge_socket'),
  category: 'forge',
  recipe: 'Socket',
};
test('Forge socket followed by Cube Blank Slate preserves the socket, potential and total costs', () => {
  const start = freshItem(base.id);
  const withSocket = craftStep(start, socket, base, [], {}, () => 0);
  const cleared = craftStep(
    withSocket,
    { recipe: 'Blank Slate', materialCosts: { 'Rune II+': 2 } },
    base,
    [],
  );
  assert.equal(cleared.sockets, 1);
  assert.equal(cleared.rarity, 'Normal');
  assert.equal(cleared.potential, 38);
  assert.deepEqual(cleared.spent, { rune: 2, 'Rune II+': 2 });
  assert.equal(withSocket.steps.length, 1);
  assert.equal(start.sockets, 0);
});
test('rejected operation leaves inputs intact', () => {
  const item = { ...freshItem(base.id), potential: 1 };
  assert.throws(() => craftStep(item, socket, base, []), /Insufficient Forge Potential/);
  assert.deepEqual(item.spent, {});
  assert.equal(item.potential, 1);
});
test('every catalog operation has a workshop', () => {
  assert.deepEqual(
    forge.filter((r) => !gearOps.has(r.kind)),
    [],
  );
  assert.deepEqual(
    catalog('cubeReference').filter(
      (r) =>
        !cubeOps.has(r.recipe) &&
        !['Runes', 'Jewels'].includes(r.family) &&
        !['SigilBind', 'OathBind'].includes(r.op),
    ),
    [],
  );
});

const idol = { id: 'test-idol', slot: 'Idol', tags: [] };
const mending = { id: 'idol-mending', recipe: 'Idol Mending', materialCosts: { core_ember: 2 } };
const tier = (roll, weight = 1) => [roll, roll, 0, 0, 1, weight];
const line = (id, tiers, side = 'Prefix') => ({ id, group: id, side, weight: 1, tiers });

test('Idol Mending never draws a weaker tier from the same-side replacement pool', () => {
  const prior = line('old', { 2: tier(40) });
  const retained = { ...line('suffix', { 1: tier(50) }, 'Suffix'), tier: 1, roll: 50 };
  const item = { ...freshItem(idol.id), rows: [{ ...prior, tier: 2, roll: 40 }, retained] };
  const eligible = line('replacement', { 1: tier(60), 2: tier(45), 5: tier(20, 1000) });
  const weaker = line('weaker', { 1: tier(60, 0), 5: tier(20) });
  const pool = [prior, retained, eligible, weaker, line('wrong-side', { 1: tier(60) }, 'Suffix')];
  for (const [draw, expected] of [
    [0, 1],
    [0.999, 2],
  ]) {
    const result = craftStep(item, mending, idol, pool, {}, () => draw);
    assert.deepEqual(result.rows[0], retained);
    assert.equal(result.rows[1].id, eligible.id);
    assert.equal(result.rows[1].tier, expected);
    assert.deepEqual(result.rows[1].tiers, eligible.tiers);
    assert.equal(result.spent.core_ember, 2);
    assert.equal(item.rows[0].id, prior.id);
  }
  assert.throws(() => craftStep(item, mending, idol, [prior, retained, weaker]), /in this sandbox/);
  assert.deepEqual(item.spent, {});
  assert.equal(item.steps.length, 0);
});

test('the Idol Mending tier floor does not constrain Dwarven Mending or ReplaceMod', () => {
  const prior = { ...line('old', { 2: tier(40) }), tier: 2, roll: 40 };
  const replacement = line('replacement', { 5: tier(20) });
  const start = { ...freshItem(idol.id), rows: [prior] };
  assert.equal(
    craftStep(
      start,
      { recipe: 'Dwarven Mending' },
      { ...idol, slot: 'DwarvenRune' },
      [replacement],
      {},
      () => 0,
    ).rows[0].tier,
    5,
  );
  assert.equal(
    craftStep(
      start,
      { category: 'forge', kind: 'ReplaceMod', costs: [] },
      base,
      [replacement],
      { mod: prior.id },
      () => 0,
    ).rows[0].tier,
    5,
  );
});
