const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createServer } = require('node:http');
const { createWikiPassiveChannel } = require('../desktop/wiki-passive-channel.cjs');
const { sha256 } = require('../scripts/wiki-passive-snapshot.cjs');
const baseline = require('../desktop/guides/passiveStatSourcesVersion.json');

function snapshot(updated) {
  const source = { build: baseline.build, patch: String(baseline.build), hotfix: baseline.hotfix + 1, updated, indexHash: '0123456789abcdef' };
  const payload = Buffer.from(JSON.stringify({ schema: 1, source,
    passives: { Life: [['Example', 'North', 'flat', [], 7, 1]] },
    nodes: [{ id: 'example', name: 'Example', region: 'North', kind: 'Small' }],
  }));
  const digest = sha256(payload);
  return { payload, manifest: { schema: 1, source,
    payload: { file: `passives-${digest}.json`, bytes: payload.length, sha256: digest },
  } };
}

test('loopback publisher: verify, cache, hotfix, refuse bad bytes and downgrade', async (t) => {
  const dir = await fs.mkdtemp(join(tmpdir(), 'oath-channel-test-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'cache.json');
  const first = snapshot(new Date(baseline.updated).toISOString());
  const next = snapshot(new Date(Date.parse(baseline.updated) + 1000).toISOString());
  let current = first;
  let mode = '';
  const requests = [];
  const server = createServer((req, res) => {
    requests.push(req.url);
    if (mode === 'timeout') return;
    if (req.url === '/fixture/manifest.json') {
      res.end(JSON.stringify(mode === 'redirect' ? {
        ...current.manifest, payload: { ...current.manifest.payload, file: '../escape' },
      } : current.manifest));
    } else if (req.url === `/fixture/${current.manifest.payload.file}`) {
      res.end(mode === 'bad' ? Buffer.alloc(current.payload.length) : current.payload);
    } else { res.writeHead(404).end(); }
  });
  t.after(() => { server.closeAllConnections(); return new Promise((ok) => server.close(ok)); });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const origin = `http://127.0.0.1:${server.address().port}/fixture/`;
  const load = createWikiPassiveChannel(origin, file);
  const a = load();
  const b = load();
  assert.equal(a, b);
  assert.equal((await a).cached, false);
  assert.equal(requests.length, 2);
  const original = await fs.readFile(file);
  current = next;
  mode = 'bad';
  assert.equal((await load()).cached, true);
  assert.deepEqual(await fs.readFile(file), original);
  mode = 'redirect';
  assert.equal((await load()).cached, true);
  assert.ok(!requests.some((url) => url.includes('escape')));
  mode = '';
  assert.equal((await load()).source.updated, next.manifest.source.updated);
  const updated = await fs.readFile(file);
  current = first;
  assert.equal((await load()).source.updated, next.manifest.source.updated);
  assert.deepEqual(await fs.readFile(file), updated);
  mode = 'timeout';
  const fallback = createWikiPassiveChannel(origin, file, { timeout: 50 });
  assert.equal((await fallback()).cached, true);
  assert.deepEqual(await fs.readFile(file), updated);
  assert.equal(await createWikiPassiveChannel(origin, join(dir, 'absent'), { timeout: 50 })(), null);
});
