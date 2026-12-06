const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdir, mkdtemp, readFile, rename, rm, writeFile } = require('node:fs/promises');
const { randomUUID, createHash } = require('node:crypto');
const { tmpdir } = require('node:os');
const { dirname, join } = require('node:path');
const { skillSnapshot } = require('../scripts/wiki-skill-diff.cjs');
const { readStoredSkillComparison, retainStoredSkillRevision } = require('../scripts/wiki-skill-store.cjs');

function revision(hotfix, hour, hash, power, build = 102) {
  return skillSnapshot({ schema: 2, game_build: build, patch: String(build), hotfix,
    game_data_updated_at: '2026-12-05T' + hour + ':00:00Z', data_hash: hash,
    files: ['skills.json'], build_pending: false,
  }, { skills: [{ Id: 'split_shot', Name: 'Split Shot', Effectiveness: power }] });
}

async function fixture(t) {
  const folder = await mkdtemp(join(tmpdir(), 'oath-skill-transport-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  let writes = Promise.resolve();
  function connect() {
    async function get(key, limit) {
      let body;
      try { body = await readFile(join(folder, key), 'utf8'); }
      catch (error) { if (error.code === 'ENOENT') return null; throw error; }
      if (Buffer.byteLength(body) > limit) throw Error('Storage size limit');
      return { body, etag: createHash('sha256').update(body).digest('hex') };
    }
    function put(key, body, condition) {
      const task = writes.then(async () => {
        const old = await get(key, 2 * 1024 * 1024);
        if (condition.ifNoneMatch === '*' ? old : old?.etag !== condition.ifMatch) return false;
        const path = join(folder, key);
        await mkdir(dirname(path), { recursive: true });
        const temp = path + '.' + randomUUID();
        await writeFile(temp, body, { flag: 'wx' });
        await rename(temp, path);
        return true;
      });
      writes = task.catch(() => {});
      return task;
    }
    return { get, put };
  }
  return connect;
}

const first = revision(1, '10', 'aaaaaaaaaaaaaaaa', 4.1334);
const next = revision(3, '12', 'bbbbbbbbbbbbbbbb', 11.4637);

test('interruption after immutable write leaves a safe head; a new worker recovers and can rebuild the gap diff', async (t) => {
  const connect = await fixture(t);
  const store = connect();
  assert.equal((await readStoredSkillComparison(store)).status, 'unavailable');
  assert.equal((await retainStoredSkillRevision(store, first)).status, 'baseline');
  assert.equal((await readStoredSkillComparison(store)).comparison, null);
  const broken = { ...store, put: (key, ...args) => {
    if (key === 'skills/head.json') throw Error('Simulated interrupted publish');
    return store.put(key, ...args);
  } };
  await assert.rejects(retainStoredSkillRevision(broken, next), /interrupted/);
  assert.equal((await readStoredSkillComparison(connect())).source.hotfix, 1);
  // A second payload cannot claim the same revision even when it is still unreachable from head.
  const conflicting = revision(3, '12', 'bbbbbbbbbbbbbbbb', 100);
  await assert.rejects(retainStoredSkillRevision(connect(), conflicting), /Conflicting payload/);
  assert.equal((await retainStoredSkillRevision(connect(), next)).status, 'advanced');
  assert.equal((await retainStoredSkillRevision(connect(), next)).status, 'unchanged');
  const { comparison } = await readStoredSkillComparison(connect());
  assert.equal(comparison.scope, 'observed-range');
  assert.deepEqual(comparison.changes[0].changes, [{ field: 'Effectiveness', before: 4.1334, after: 11.4637 }]);
  assert.equal(comparison.before.hotfix, 1);
  assert.equal(comparison.after.hotfix, 3);
});

test('head cannot move backwards when another worker wins compare-and-swap', async (t) => {
  const connect = await fixture(t);
  const store = connect();
  await retainStoredSkillRevision(store, first);
  const late = revision(0, '13', 'cccccccccccccccc', 12, 103);
  let rivalRan = false;
  const race = { ...store, put: async (key, ...args) => {
    if (key === 'skills/head.json' && !rivalRan) {
      rivalRan = true;
      assert.equal((await retainStoredSkillRevision(connect(), late)).status, 'advanced');
    }
    return store.put(key, ...args);
  } };
  await assert.rejects(retainStoredSkillRevision(race, next), /chronological/);
  const { comparison } = await readStoredSkillComparison(connect());
  assert.equal(comparison.after.build, 103);
  assert.equal(comparison.scope, 'observed-range');
});

test('R2 binding adapter uses atomic headers and leaves storage errors visible', async () => {
  const { createR2SkillStore } = require('../scripts/wiki-skill-r2.cjs');
  const bytes = 'fixture';
  let last;
  let error;
  const store = createR2SkillStore({
    get: async () => ({ size: bytes.length, etag: 'etag', text: async () => bytes }),
    put: async (...args) => { if (error) throw error; last = args; return null; },
  });
  assert.equal(await store.put('skills/head.json', bytes, { ifMatch: 'etag' }), false);
  assert.equal(last[2].onlyIf.get('If-Match'), '"etag"');
  assert.equal(await store.put('skills/revisions/fixture.json', bytes, { ifNoneMatch: '*' }), false);
  assert.equal(last[2].onlyIf.get('If-None-Match'), '*');
  await assert.rejects(store.put('x', bytes, {}), /conditional/);
  assert.deepEqual(await store.get('x', 7), { body: bytes, etag: 'etag' });
  await assert.rejects(store.get('x', 6), /oversized/);
  error = Error('Bucket unavailable');
  await assert.rejects(store.put('x', bytes, { ifNoneMatch: '*' }), /Bucket unavailable/);
});

test('cold readers recover bounded history, without synthetic baseline or omitted hotfix', async (t) => {
  const connect = await fixture(t);
  const { readStoredSkillHistory } = require('../scripts/wiki-skill-store.cjs');
  assert.deepEqual(await readStoredSkillHistory(connect()), []);
  await retainStoredSkillRevision(connect(), first);
  await retainStoredSkillRevision(connect(), next);
  let entries = await readStoredSkillHistory(connect());
  assert.deepEqual(entries.map((x) => [x.source.hotfix, x.status]), [[3, 'compared'], [1, 'baseline']]);
  assert.equal(entries[0].comparison.scope, 'observed-range');

  for (let n = 4; n <= 16; n++) {
    const snapshot = revision(n, '13', n.toString(16).padStart(16, '0'), n);
    snapshot.source.updated = '2026-12-05T13:' + String(n).padStart(2, '0') + ':00.000Z';
    await retainStoredSkillRevision(connect(), snapshot);
  }
  entries = await readStoredSkillHistory(connect());
  assert.deepEqual(entries.map((x) => x.source.hotfix), Array.from({ length: 12 }, (_, i) => 16 - i));
  assert.equal(entries.at(-1).comparison.before.hotfix, 4);
  assert.ok(entries.every((entry) => entry.status === 'compared'));
  assert.equal((await readStoredSkillHistory(connect(), 2)).length, 2);
  await assert.rejects(readStoredSkillHistory(connect(), 13), /history limit/);
});

test('legacy pair migrates without inventing a baseline for unknown older history', async (t) => {
  const connect = await fixture(t);
  const { readStoredSkillHistory } = require('../scripts/wiki-skill-store.cjs');
  const { encode, archiveName } = require('../scripts/wiki-skill-archive.cjs');
  const store = connect();
  const names = [next, first].map((snapshot) => archiveName(snapshot, encode(snapshot)));
  for (const [i, snapshot] of [next, first].entries()) {
    await store.put('skills/revisions/' + names[i].slice(0, 17) + '.json', encode(snapshot), { ifNoneMatch: '*' });
  }
  await store.put('skills/head.json', JSON.stringify({ schema: 1, latest: names[0], previous: names[1] }), { ifNoneMatch: '*' });
  assert.deepEqual((await readStoredSkillHistory(connect())).map((x) => x.source.hotfix), [3]);
  const later = revision(4, '13', 'dddddddddddddddd', 8);
  await retainStoredSkillRevision(connect(), later);
  const entries = await readStoredSkillHistory(connect());
  assert.deepEqual(entries.map((x) => x.source.hotfix), [4, 3]);
  assert.equal(entries[1].comparison.before.hotfix, 1);
});
