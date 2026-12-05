import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveLadderTreeSource,
  readLadderTree,
  readLadderAscendancy,
} from '../ladderTreeSource.mjs';

const origin = 'https://api.playbrokenoath.com/v1/';
const assertPath = (expected, reply) => async (url) => {
  assert.equal(url, origin + expected);
  return reply;
};

test('uses saved build even if the current game has the same passive tree revision', async () => {
  const historical = await resolveLadderTreeSource(102, () => assert.fail('current index request'));
  assert.deepEqual(historical, { build: 102, reference: false });
  const old = [{ Id: 'shared', Name: 'Old name', Links: ['only-in-102'] }];
  assert.deepEqual(
    await readLadderTree(
      historical,
      27,
      assertPath('static/b102/passive_tree.json', { Version: 27, nodes: old }),
    ),
    old,
  );
});

test('missing saved build takes only a confirmed current archive and marks it as reference', async () => {
  const index = { game_build: 103, build_pending: false, archive: 'v1/static/b103' };
  assert.deepEqual(await resolveLadderTreeSource(null, assertPath('game-data/index.json', index)), {
    build: 103,
    reference: true,
  });
  for (const bad of [
    { ...index, build_pending: true },
    { ...index, archive: 'v1/static/b102' },
  ]) {
    await assert.rejects(resolveLadderTreeSource(null, assertPath('game-data/index.json', bad)));
  }
});

test('mismatched and missing archives never substitute the current tree', async () => {
  const source = { build: 102, reference: false };
  await assert.rejects(
    readLadderTree(
      source,
      26,
      assertPath('static/b102/passive_tree.json', { Version: 27, nodes: [{ Id: 'shared' }] }),
    ),
    /Different passive revision/,
  );
  let calls = 0;
  await assert.rejects(
    readLadderTree(source, 27, async () => {
      calls++;
      throw Error('404');
    }),
    /404/,
  );
  assert.equal(calls, 1);
});

test('uses the saved ascendancy revision instead of overwriting reused node IDs', async () => {
  const older = { Id: 'shared', Name: 'old crown' };
  const newer = { Id: 'shared', Name: 'new crown' };
  const payload = {
    Tree: {
      TreeVersion: 8,
      Classes: { Mage: [older] },
      Asc2: { TreeVersion: 13, Classes: { Mage: [newer] } },
    },
  };
  const source = { build: 102, reference: false };
  const read = assertPath('static/b102/dragonling.json', payload);
  assert.deepEqual(await readLadderAscendancy(source, 8, 'Mage', read), [older]);
  assert.deepEqual(await readLadderAscendancy(source, 13, 'Mage', read), [newer]);
  await assert.rejects(
    readLadderAscendancy(source, 12, 'Mage', read),
    /Different ascendancy revision/,
  );
});
