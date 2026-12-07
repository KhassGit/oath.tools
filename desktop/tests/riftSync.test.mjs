import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import usage from '../personal/usage.cjs';

test('Rift sync sends visits before prices arrive and refreshes the same visits with quotes', async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'rift-sync-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(
    path.join(dir, 'usage.json'),
    JSON.stringify({ enabled: true, id: 'test', telemetryRevision: 3 }),
  );
  const jobs = new Map();
  t.mock.method(globalThis, 'setInterval', (fn) => {
    jobs.set(fn.name, fn);
    return { unref() {} };
  });
  t.mock.method(globalThis, 'setTimeout', () => ({ unref() {} }));
  const reports = [];
  let onHistoryPost;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (new URL(url).pathname === '/rift-history')
      reports.push(JSON.parse(gunzipSync(options.body)));
    if (onHistoryPost) await onHistoryPost();
    return new Response(null, { status: 204 });
  });
  const events = new Map();
  const app = {
    on: (name, fn) => events.set(name, fn),
    getPath: () => dir,
    getVersion: () => '1.0',
    isPackaged: true,
  };
  const handlers = { handle() {}, on() {} };
  let snapshot = null;
  usage.startUsage(
    app,
    handlers,
    false,
    undefined,
    undefined,
    undefined,
    undefined,
    () => snapshot,
  );
  const sync = jobs.get('sendHistory');
  await sync();
  assert.equal(reports.length, 0);
  snapshot = { hero: 'Ranger', sessions: [{ visits: [{ at: 123 }] }], lootQuotes: {} };
  await events.get('rift-visit-recorded')();
  assert.deepEqual(reports, [snapshot]);
  snapshot = { ...snapshot, quoteDate: '2026-12-03', lootQuotes: { coins: {} } };
  await sync();
  await sync();
  assert.equal(reports.length, 2);
  assert.deepEqual(reports[1], snapshot);

  const started = Promise.withResolvers();
  const release = Promise.withResolvers();
  onHistoryPost = () => {
    started.resolve();
    return release.promise;
  };
  const visit = events.get('rift-visit-recorded');
  snapshot = { ...snapshot, sessions: [{ visits: [{ at: 123 }, { at: 456 }] }] };
  const sending = visit();
  await started.promise;
  snapshot = { ...snapshot, sessions: [{ visits: [{ at: 123 }, { at: 456 }, { at: 789 }] }] };
  await visit();
  assert.equal(reports.length, 3);
  release.resolve();
  await sending;
  assert.equal(reports.length, 4);
  assert.deepEqual(reports[3], snapshot);
});

test('restart in another league delivers the pending Rift before the current snapshot', async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'rift-retry-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(
    path.join(dir, 'usage.json'),
    JSON.stringify({ enabled: true, id: 'test', telemetryRevision: 3 }),
  );
  let sync;
  t.mock.method(globalThis, 'setInterval', (fn) => {
    if (fn.name === 'sendHistory') sync = fn;
    return { unref() {} };
  });
  t.mock.method(globalThis, 'setTimeout', () => ({ unref() {} }));
  const posted = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(new URL(url).pathname, '/rift-history');
    posted.push([
      JSON.parse(gunzipSync(options.body)).league,
      options.headers['X-History-Revision'],
    ]);
    return new Response(null, { status: posted.length === 1 ? 503 : 204 });
  });
  for (const league of ['A', 'B']) {
    usage.startUsage(
      { getPath: () => dir, on() {}, isPackaged: true },
      { handle() {}, on() {} },
      false,
      null,
      null,
      null,
      null,
      () => ({ league, sessions: [{ visits: [{ at: 123 }] }] }),
      { league, selectedAt: 1 },
    );
    await sync();
  }
  await sync();
  assert.deepEqual(posted, [
    ['A', '1'],
    ['A', '1'],
    ['B', '2'],
  ]);
});

test('disabling telemetry clears failed Rift uploads and keeps retries off after restart', async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'rift-disabled-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(
    path.join(dir, 'usage.json'),
    JSON.stringify({ enabled: true, id: 'test', telemetryRevision: 3 }),
  );
  let sync;
  const handlers = new Map();
  t.mock.method(globalThis, 'setInterval', (fn) => {
    if (fn.name === 'sendHistory') sync = fn;
    return { unref() {} };
  });
  t.mock.method(globalThis, 'setTimeout', () => ({ unref() {} }));
  const post = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }));
  const start = () =>
    usage.startUsage(
      { getPath: () => dir, on() {}, isPackaged: true },
      { handle: (name, fn) => handlers.set(name, fn), on() {} },
      false,
      null,
      null,
      null,
      null,
      () => ({ league: 'A', sessions: [{ visits: [{ at: 123 }] }] }),
      { league: 'A', selectedAt: 1 },
    );
  start();
  await sync();
  const pending = path.join(dir, 'rift-upload.pending');
  assert.equal(existsSync(pending), true);
  handlers.get('usage-setting')(null, false);
  assert.equal(existsSync(pending), false);
  start();
  assert.equal(handlers.get('usage-setting')(), false);
  await sync();
  assert.equal(post.mock.callCount(), 1);
});

test('Rift rejections preserve the last receipt and only a size rejection shows the size warning', async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'rift-invalid-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(
    path.join(dir, 'usage.json'),
    JSON.stringify({ enabled: true, id: 'test', telemetryRevision: 3 }),
  );
  let sync;
  const handlers = new Map();
  t.mock.method(globalThis, 'setInterval', (fn) => {
    if (fn.name === 'sendHistory') sync = fn;
    return { unref() {} };
  });
  t.mock.method(globalThis, 'setTimeout', () => ({ unref() {} }));
  const posted = [];
  let at = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (new URL(url).pathname !== '/rift-history') return new Response(null, { status: 204 });
    posted.push(JSON.parse(gunzipSync(options.body)).at);
    return new Response(null, { status: [204, 400, 413, 422, 204][at] });
  });
  usage.startUsage(
    { getPath: () => dir, on() {}, isPackaged: true },
    { handle: (key, handler) => handlers.set(key, handler), on() {} },
    false,
    null,
    null,
    null,
    null,
    () => ({ at }),
  );
  let firstAccepted;
  for (at = 0; at < 5; at++) {
    await sync();
    await sync();
    const status = handlers.get('history-sync-status')();
    if (at === 0) firstAccepted = status.acceptedAt;
    assert.ok(firstAccepted > 0);
    if (at > 0 && at < 4) assert.equal(status.acceptedAt, firstAccepted);
    assert.equal(status.oversized, at === 2);
  }
  assert.deepEqual(posted, [0, 1, 2, 3, 4]);
});

test('scan retries preserve profile delivery without a Steam nickname', async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'profile-report-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(
    path.join(dir, 'usage.json'),
    JSON.stringify({ enabled: true, telemetryRevision: 3 }),
  );
  let tick;
  t.mock.method(globalThis, 'setInterval', (fn) => {
    if (fn.name === 'send') tick = fn;
    return { unref() {} };
  });
  t.mock.method(globalThis, 'setTimeout', () => ({ unref() {} }));
  const reportHero = { name: 'Test', role: 'Mage', build: { level: 90 } };
  const hero = { ...reportHero, displayName: 'Private Steam nickname' };
  const farm = { duration: 1000 };
  const hud = { state: 'waiting', events: [] };
  const profiles = [],
    failures = [];
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const data = JSON.parse(options.body);
    if (data.scanFailure) {
      failures.push(data.scanFailure.key);
      if (failures.length === 1) throw Error('network unavailable');
    } else if (new URL(_url).pathname === '/heartbeat')
      profiles.push([data.hero, data.farm, data.hud]);
    return new Response(null, { status: 204 });
  });
  const record = usage.startUsage(
    { on() {}, getPath: () => dir, getVersion: () => '1.4.213', isPackaged: true },
    { handle() {}, on() {} },
    false,
    () => farm,
    () => hero,
    () => {
      if (!profiles.length) throw Error('HUD snapshot unavailable');
      return hud;
    },
  );
  record(false, { reason: 'copy' });
  await tick();
  await tick();
  await tick();
  assert.deepEqual(profiles, [
    [reportHero, farm, undefined],
    [reportHero, farm, hud],
    [reportHero, farm, hud],
  ]);
  assert.equal(failures.length, 2);
  assert.equal(failures[0], failures[1]);
});
