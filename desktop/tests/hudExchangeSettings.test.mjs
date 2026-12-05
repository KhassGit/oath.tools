import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const Module = require('node:module');
const trackerPath = require.resolve('../personal/tracker.cjs');

async function start(dir) {
  const handlers = new Map();
  const app = new EventEmitter();
  app.getPath = () => dir;
  const ipcMain = { on() {}, handle: (key, fn) => handlers.set(key, fn) };
  const screen = { getAllDisplays: () => [] };
  const original = Module._load;
  delete require.cache[trackerPath];
  Module._load = function (id, ...args) {
    return id === 'electron' ? { app, ipcMain, screen } : original.call(this, id, ...args);
  };
  let startTracker;
  try {
    ({ startTracker } = require(trackerPath));
  } finally {
    Module._load = original;
  }
  await startTracker(
    () => null,
    false,
    undefined,
    undefined,
    { reportId: 'test' },
    () => {},
  );
  return {
    settings: () => handlers.get('personal-stats')().settings,
    change: (patch) => handlers.get('personal-hud')(null, patch),
    stop: () => app.emit('before-quit'),
  };
}

test('HUD Exchange toggles preserve legacy full setting and save independently across restarts', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'oath-hud-exchange-'));
  const saved = process.env.BROKEN_OATH_SAVED;
  process.env.BROKEN_OATH_SAVED = dir;
  const stop = [];
  t.after(async () => {
    stop.forEach((fn) => fn());
    if (saved === undefined) delete process.env.BROKEN_OATH_SAVED;
    else process.env.BROKEN_OATH_SAVED = saved;
    await rm(dir, { recursive: true, force: true });
  });
  const file = join(dir, 'personal-stats-test.league-v2.json');
  const legacy = { sessions: {}, settings: { showGraphs: false, showQuote: false } };
  await writeFile(file, JSON.stringify(legacy));

  let tracker = await start(dir);
  stop.push(tracker.stop);
  assert.equal(tracker.settings().showQuote, false);
  assert.equal(tracker.settings().showMiniQuote !== false, true);
  await tracker.change({ showGraphs: true });
  assert.equal(tracker.settings().showMiniQuote, true);
  await tracker.change({ showMiniQuote: false });
  await tracker.change({ showQuote: true });
  tracker.stop();

  tracker = await start(dir);
  stop.push(tracker.stop);
  assert.equal(tracker.settings().showQuote, true);
  assert.equal(tracker.settings().showMiniQuote, false);
  await tracker.change({ showGraphs: false });
  assert.equal(tracker.settings().showQuote, true);
  assert.equal(tracker.settings().showMiniQuote, false);
});
