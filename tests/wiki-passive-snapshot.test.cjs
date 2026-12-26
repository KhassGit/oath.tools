const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { makeSnapshot, stage, sha256 } = require('../scripts/wiki-passive-snapshot.cjs');
const baseline = require('../desktop/guides/passiveStatSourcesVersion.json');

const index = {
  schema: 2, game_build: baseline.build, patch: String(baseline.build), hotfix: baseline.hotfix + 1, build_pending: false,
  game_data_updated_at: baseline.updated, data_hash: '0123456789abcdef',
  files: ['passive_tree.json'],
};
const actual125 = require('./fixtures/official-metadata-125.json');
const version = { schema: 1, game_data: { game_build: baseline.build, patch: String(baseline.build) } };
const mods = [{ Stat: 'Life', Mode: 'flat', Tags: [], Value: 7, Path: 'LOCAL_SECRET' }];
const nodes = [
  { Id: 'keystone', Name: 'Example', Kind: 'Keystone', Text: 'Trade-off', Region: 'North', Mods: mods },
  { Id: 'node', Name: 'Power', Kind: 'Small', Region: 'North', Mods: mods, Path: 'LOCAL_SECRET' },
  { Id: 'hidden', Name: 'LOCAL_SECRET', Kind: 'Small', Region: 'North', Mods: mods },
];
function feed({ first = index, last = first, game = version, tree = { nodes } } = {}) {
  let indexReads = 0;
  return async (url, opts) => {
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.credentials, 'omit');
    assert.ok(opts.signal instanceof AbortSignal);
    assert.ok(url.startsWith('https://api.playbrokenoath.com/v1/'));
    return Response.json(url.endsWith('/index.json') ? (indexReads++ ? last : first) :
      url.endsWith('/version.json') ? game : tree);
  };
}

test('allowlisted projection, immutable hash, deterministic ordering', async () => {
  const snapshot = await makeSnapshot(feed());
  const reordered = await makeSnapshot(feed({ tree: { nodes: [...nodes].reverse() } }));
  assert.deepEqual(snapshot, reordered);
  assert.equal(snapshot.manifest.payload.sha256, sha256(snapshot.payload));
  assert.equal(snapshot.manifest.payload.bytes, snapshot.payload.length);
  assert.equal(snapshot.manifest.payload.file, `passives-${sha256(snapshot.payload)}.json`);
  assert.equal(JSON.parse(snapshot.payload).nodes.length, 2);
  assert.doesNotMatch(snapshot.payload.toString(), /LOCAL_SECRET|Path/);
});

test('version schema 2 works for unchanged rules; new rules explicitly retain the prior projection', async () => {
  const game = { ...version, schema: 2, game_build: index.game_build, patch: index.patch };
  assert.deepEqual(await makeSnapshot(feed({ game })), await makeSnapshot(feed()));
  await assert.rejects(makeSnapshot(feed({ game: { ...game, game_build: index.game_build + 1 } })), /disagree/);
  await assert.rejects(makeSnapshot(feed({ first: actual125.index, game: actual125.version })), /incompatible with the legacy passive projection/);
  await assert.rejects(makeSnapshot(feed({ first: { ...index, rules_version: 2, hotfix: baseline.hotfix,
    game_data_updated_at: new Date(Date.parse(baseline.updated) - 1000).toISOString() } })), /predates/);
  await assert.rejects(makeSnapshot(feed({ last: { ...index, rules_version: 2 } })), /changed/);
  await assert.rejects(makeSnapshot(feed({ last: { ...index, rules_version: null } })), /changed/);
});

test('rejects pending, stale, oversized, unavailable or inconsistent inputs', async () => {
  await assert.rejects(makeSnapshot(feed({ first: { ...index, build_pending: true } })), /pending/);
  await assert.rejects(makeSnapshot(feed({ game: { schema: 1 } })), /disagree/);
  await assert.rejects(makeSnapshot(feed({ first: { ...index, hotfix: baseline.hotfix,
    game_data_updated_at: new Date(Date.parse(baseline.updated) - 1000).toISOString() } })), /predates/);
  await assert.rejects(makeSnapshot(feed({ last: { ...index, data_hash: '0000000000000000' } })), /changed/);
  await assert.rejects(makeSnapshot(feed({ tree: { nodes, extra: 'x'.repeat(4 * 1024 * 1024) } })), /size limit/);
  await assert.rejects(makeSnapshot(async () => { throw Error('timed out'); }), /timed out/);
});

test('stages payload first, preserves last valid manifest and rejects collisions', async (t) => {
  const dir = await fs.mkdtemp(join(tmpdir(), 'oath-public-projection-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const snapshot = await makeSnapshot(feed());
  const payloadPath = join(dir, snapshot.manifest.payload.file);
  const manifestPath = join(dir, 'manifest.json');
  await fs.writeFile(payloadPath, 'incorrect pre-existing bytes');
  await assert.rejects(stage(dir, snapshot), { code: 'EEXIST' });
  await assert.rejects(fs.stat(manifestPath), { code: 'ENOENT' });
  await fs.unlink(payloadPath);
  await stage(dir, snapshot);
  const before = await fs.readFile(manifestPath);
  await stage(dir, snapshot);
  assert.deepEqual(await fs.readFile(payloadPath), snapshot.payload);
  const changedAtSameRevision = await makeSnapshot(feed({
    tree: { nodes: nodes.map((node) => ({ ...node, Text: 'changed' })) },
  }));
  await assert.rejects(stage(dir, changedAtSameRevision), /overwrite/);
  const newer = { ...index, game_data_updated_at: new Date(Date.parse(baseline.updated) + 1000).toISOString() };
  const advanced = await makeSnapshot(feed({ first: newer }));
  await stage(dir, advanced);
  const after = await fs.readFile(manifestPath);
  assert.notDeepEqual(after, before);
  await assert.rejects(stage(dir, snapshot), /regress/);
  assert.deepEqual(await fs.readFile(manifestPath), after);
});
