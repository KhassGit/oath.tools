const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { basename, dirname, join, resolve } = require('node:path');
const { createWikiPassiveChannel } = require('../desktop/wiki-passive-channel.cjs');
const { makeSnapshot, stage, IncompatiblePassiveRulesError } = require('./wiki-passive-snapshot.cjs');

async function dryRun() {
  const parent = await fs.realpath(tmpdir());
  const directory = await fs.mkdtemp(join(parent, 'oath-wiki-dry-run-'));
  const manifestPath = join(directory, 'manifest.json');
  const cache = join(directory, 'cache.json');
  const origin = 'http://127.0.0.1:8898/wiki-dry-run/';
  try {
    const snapshot = await makeSnapshot();
    await stage(directory, snapshot);
    const files = new Map([
      [new URL('manifest.json', origin).href, manifestPath],
      [new URL(snapshot.manifest.payload.file, origin).href, join(directory, snapshot.manifest.payload.file)],
    ]);
    const readFresh = createWikiPassiveChannel(origin, cache, {
      fetcher: async (target) => {
        const path = files.get(String(target));
        return path ? new Response(await fs.readFile(path)) : new Response(null, { status: 404 });
      },
    });
    const first = await readFresh();
    assert.equal(first?.cached, false, 'Staged snapshot must pass the desktop validator');
    assert.deepEqual(first.source, snapshot.manifest.source);
    const cacheBytes = await fs.readFile(cache);
    const readOffline = createWikiPassiveChannel(origin, cache, {
      fetcher: async () => { throw Error('Offline dry run'); },
    });
    assert.deepEqual(await readOffline(), { ...first, cached: true });
    assert.deepEqual(await fs.readFile(cache), cacheBytes);
    return {
      build: first.source.build,
      patch: first.source.patch,
      hotfix: first.source.hotfix,
      updated: first.source.updated,
      sha256: snapshot.manifest.payload.sha256,
      bytes: snapshot.manifest.payload.bytes,
      nodes: first.nodes.length,
      groups: Object.values(first.passives).reduce((sum, rows) => sum + rows.length, 0),
    };
  } finally {
    const final = await fs.realpath(directory);
    if (dirname(final) !== resolve(parent) || !/^oath-wiki-dry-run-[a-zA-Z0-9]+$/.test(basename(final)))
      throw Error('Unexpected temporary directory');
    await fs.rm(final, { recursive: true, force: true });
  }
}

if (require.main === module) dryRun().then((report) => {
  console.log('Wiki snapshot dry run passed (nothing published).');
  console.log(JSON.stringify(report));
}).catch((error) => {
  if (error instanceof IncompatiblePassiveRulesError) {
    console.log(`::warning::Wiki snapshot dry run skipped: ${error.message}`);
    return;
  }
  console.error(error.message);
  process.exitCode = 1;
});
