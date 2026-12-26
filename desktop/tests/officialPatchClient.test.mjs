import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { confirmOfficialPatch, createOfficialPatchStatus } from '../guides/officialPatchClient.mjs';
import { patchDataWithoutNotes } from '../guides/patchDataStatus.mjs';
import { patchNotes } from '../guides/patchNotes.mjs';

const index = (build, label = String(build)) => ({
  schema: 2,
  game_build: build,
  patch: label,
  hotfix: build === 102 ? 1 : 0,
  data_hash: 'a'.repeat(16),
  build_pending: false,
  game_data_updated_at: build === 102 ? '2026-12-04T12:00:00Z' : '2026-12-05T12:00:00Z',
});
const version = (item) => ({
  schema: 1,
  game_data: { game_build: item.game_build, patch: item.patch },
});
const response = (data) =>
  new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } });
test('requires a published index and matching official metadata and preserves the official label', () => {
  const actual = index(103, '0.68.0');
  assert.equal(confirmOfficialPatch(actual, version(actual)).label, '0.68.0');
  assert.equal(confirmOfficialPatch({ ...actual, build_pending: true }, version(actual)), null);
  assert.equal(confirmOfficialPatch({ ...actual, data_hash: 'not-a-hash' }, version(actual)), null);
  assert.equal(confirmOfficialPatch(actual, version(index(103))), null);
  assert.equal(confirmOfficialPatch(actual, version(index(102))), null);
});

test('real Patch 125 metadata confirms status without interpreting its new rules', () => {
  const fixture = JSON.parse(
    readFileSync(new URL('../../tests/fixtures/official-metadata-125.json', import.meta.url)),
  );
  const { index, version } = fixture;
  assert.deepEqual(confirmOfficialPatch(index, version), {
    build: 125,
    label: '125',
    hotfix: 2,
    updated: '2026-12-26T00:36:15.000Z',
    hash: '4f2cb327971a10ed',
  });
  for (const bad of [{ game_build: 124 }, { patch: '124' }, { schema: '2' }, { schema: 3 }]) {
    assert.equal(confirmOfficialPatch(index, { ...version, ...bad }), null);
  }
  assert.equal(
    confirmOfficialPatch(index, { ...version, game_data: { game_build: 124, patch: '125' } }),
    null,
  );
});

test('open status independently advances then yields to the matching editorial article', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const held = new Map(),
    emitted = [],
    calls = [];
  let live = index(102),
    offline = false;
  const storage = {
    getItem: (key) => held.get(key),
    setItem: (key, value) => held.set(key, value),
  };
  const fetchImpl = async (url, options) => {
    calls.push(url);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    if (offline) throw Error('offline');
    const reply = response(url.endsWith('index.json') ? live : version(live));
    Object.defineProperty(reply, 'url', { value: url });
    return reply;
  };
  const status = createOfficialPatchStatus({
    storage,
    fetchImpl,
    pollMs: 200,
    onChange: (value) => emitted.push(value),
  });
  t.after(() => status.deactivate());
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  status.activate();
  status.activate();
  await settle();
  assert.equal(calls.length, 2);
  assert.equal(patchDataWithoutNotes(status.snapshot(), patchNotes), null);
  live = index(103);
  t.mock.timers.tick(200);
  await settle();
  assert.equal(
    patchDataWithoutNotes(
      status.snapshot(),
      patchNotes.filter((note) => note.patch < 103),
    ).label,
    '103',
  );
  assert.equal(patchDataWithoutNotes(status.snapshot(), patchNotes), null);
  live = { ...index(104), build_pending: true };
  t.mock.timers.tick(200);
  await settle();
  assert.equal(status.snapshot().label, '103');
  assert.equal(status.snapshot().cached, true);
  offline = true;
  t.mock.timers.tick(200);
  await settle();
  assert.equal(status.snapshot().label, '103');
  assert.equal(emitted.length, 3);
  assert.equal(createOfficialPatchStatus({ storage, fetchImpl }).snapshot().cached, true);
  status.deactivate();
  const stoppedCalls = calls.length;
  t.mock.timers.tick(400);
  await settle();
  assert.equal(calls.length, stoppedCalls);
});
