import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import wiki from '../wiki-data.cjs';

const index = (game_build = 102, hotfix = 1) => ({
  schema: 2,
  game_build,
  hotfix,
  game_data_updated_at: '2026-12-04T16:17:59Z',
  files: ['passive_tree.json'],
});
const node = (Id, Stat, Value, Tags = []) => ({
  Id,
  Name: Id,
  Region: 'Start',
  Mods: [{ Stat, Value, Tags, Mode: 'Flat' }],
  Kind: Id === 'ignite' ? 'Keystone' : 'Small',
  ...(Id === 'ignite' && { Text: 'More Fire damage.', Price: '-10% to maximum Block.' }),
  Flavour: 'not needed in the public Wiki cache',
});
const tree = { nodes: [node('vitality', 'Life', 12), node('ignite', 'Damage', 9, ['Fire'])] };

test('only public passive fields are projected, with duplicates grouped by node identity', () => {
  const hidden = { ...node('hidden', 'Life', 99), Name: 'Hidden' };
  const a = node('first', 'Life', 2);
  const b = { ...a, Id: 'second' };
  assert.deepEqual(wiki.projectPublicPassives({ nodes: [a, a, b, hidden] }).Life, [
    ['first', 'Start', 'Flat', [], 2, 2],
  ]);
});

test('public snapshot needs no local game and survives offline, invalid and older updates', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'public-wiki-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'passives.json');
  let ms = 0,
    calls = 0,
    offered = index(),
    data = tree,
    online = true;
  const fetcher = async (url, opts) => {
    calls++;
    assert.match(
      url,
      /^https:\/\/api\.playbrokenoath\.com\/v1\/game-data\/(index|passive_tree)\.json$/,
    );
    assert.equal(opts.credentials, 'omit');
    if (!online) throw new Error('offline');
    return Response.json(url.endsWith('index.json') ? offered : data);
  };
  const create = () => wiki.createPublicWikiPassives(file, fetcher, () => ms);
  const load = create();
  const first = await load();
  assert.equal(first.build, 102);
  assert.equal(first.passives.Life[0][4], 12);
  assert.equal(first.cached, false);
  assert.equal(calls, 3);
  assert.equal((await load()).build, 102);
  assert.equal(calls, 3);
  const saved = await fs.readFile(file, 'utf8');
  assert.ok(!saved.includes('Flavour'));
  assert.equal(first.nodes.find((node) => node.id === 'ignite').price, '-10% to maximum Block.');
  // A rules-v2 index still has schema 2 but must never trigger the legacy decoder.
  offered = { ...index(125), rules_version: 2 };
  const beforeV2 = calls;
  ms += 300000;
  assert.equal((await load()).build, 102);
  assert.equal((await load()).cached, true);
  assert.equal(calls, beforeV2 + 1);
  assert.equal(await fs.readFile(file, 'utf8'), saved);
  offered = index(103);
  data = { nodes: [] };
  ms += 300000;
  assert.equal((await load()).build, 102);
  assert.equal(await fs.readFile(file, 'utf8'), saved);
  offered = index(100);
  ms += 300000;
  assert.equal((await load()).cached, true);
  online = false;
  const offline = await create()();
  assert.equal(offline.build, 102);
  assert.deepEqual(offline.nodes, first.nodes);
  const previous = JSON.parse(saved);
  previous.schema = 1;
  previous.tree = {
    nodes: previous.tree.nodes.map(({ Id, Name, Region, Mods }) => ({ Id, Name, Region, Mods })),
  };
  await fs.writeFile(file, JSON.stringify(previous));
  assert.deepEqual((await create()()).nodes, []);
  online = true;
  offered = index();
  data = tree;
  assert.deepEqual((await create()()).nodes, first.nodes);
  online = true;
  offered = index(102, 2);
  data = tree;
  ms += 300000;
  assert.equal((await load()).hotfix, 2);
});

test('one accepted revision supplies the article and its map online and from the offline cache', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'public-wiki-layout-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'passives.json');
  let ms = 0;
  let calls = 0;
  let online = true;
  let inconsistent = false;
  const target = 'ng_tree2_gravemend_s2';
  const first = { ...index(103, 0), data_hash: '103a' };
  const data = {
    Version: 27,
    nodes: [
      { ...node('ignite', 'Damage', 9, ['Fire']), X: 0, Y: 0, Links: [target] },
      {
        ...node(target, 'MinionLife', 12),
        Name: 'Stitched Flesh',
        X: 732,
        Y: -1190,
        Links: ['ignite'],
      },
    ],
  };
  const fetcher = async (url) => {
    if (!online) throw new Error('offline');
    calls++;
    if (url.endsWith('index.json'))
      return Response.json({
        ...first,
        data_hash: inconsistent ? (calls === 5 ? '103b' : '103c') : '103a',
      });
    return Response.json(data);
  };
  const create = () => wiki.createPublicWikiPassives(file, fetcher, () => ms);
  const load = create();
  const live = await load();
  const location = live.layout.find(([id]) => id === target);
  assert.deepEqual(location, [target, 732, -1190, ['ignite']]);
  assert.equal(live.nodes.find(({ id }) => id === target).name, 'Stitched Flesh');
  assert.equal(live.layoutVersion, 27);
  assert.equal((await load()).cached, false);
  assert.equal(calls, 3);

  inconsistent = true;
  ms += 300000;
  calls = 4;
  data.nodes[1].X = 0;
  const kept = await load();
  assert.equal(kept.cached, true);
  assert.deepEqual(
    kept.layout.find(([id]) => id === target),
    location,
  );
  online = false;
  const offline = await create()();
  assert.equal(offline.cached, true);
  assert.deepEqual(
    offline.layout.find(([id]) => id === target),
    location,
  );
  assert.deepEqual(offline.nodes, live.nodes);
});
