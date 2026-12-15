const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../main.cjs'), 'utf8');
const start = source.indexOf('    const defaults = {');
const end = source.indexOf("    ipcMain.handle('copy-build-link'", start);
assert.ok(start >= 0 && end > start);

function settings(saved = {}) {
  let handler;
  const probes = [];
  const writes = [];
  const messages = [];
  const ctx = {
    settingsPath: 'shortcuts.json',
    testMode: false,
    compactBounds: true,
    showOverlay() {},
    startTrade() {},
    worker: { stdin: { writable: true, write: (line) => messages.push(JSON.parse(line)) } },
    fs: {
      readFileSync: () => JSON.stringify(saved),
      writeFileSync: (_, data) => writes.push(JSON.parse(data)),
      renameSync() {},
    },
    ipcMain: {
      handle: (_, fn) => {
        handler = fn;
      },
    },
    globalShortcut: {
      register: (key) => {
        probes.push(key);
        return true;
      },
      unregister() {},
    },
    tray: { setToolTip() {} },
  };
  vm.runInNewContext(source.slice(start, end) + '\ncaptureKey();', ctx);
  return { request: (data) => handler(null, data), probes, writes, messages };
}

test('copy and reserved capture shortcuts are rejected before probing or saving', () => {
  const p = settings();
  p.probes.length = 0;
  p.messages.length = 0;
  for (const [key, reason] of [
    ['Ctrl+C', 'game-copy'],
    ['F12', 'windows-reserved'],
    ['Ctrl+Shift+F12', 'windows-reserved'],
  ]) {
    const result = p.request({ action: 'capture', key });
    assert.equal(result.error, true);
    assert.equal(result.reason, reason);
  }
  assert.equal(p.request().capture, 'Ctrl+D');
  assert.deepEqual(p.probes, []);
  assert.deepEqual(p.writes, []);
  assert.deepEqual(p.messages, []);
});

test('legacy saved conflicting capture stays visible but is not armed or rewritten', () => {
  for (const [key, reason] of [
    ['ctrl+c', 'game-copy'],
    ['Alt+F12', 'windows-reserved'],
  ]) {
    const p = settings({ capture: key });
    assert.equal(p.request().capture, key);
    assert.equal(p.request().captureWarning, reason);
    assert.equal(p.messages.at(-1).key, '');
    assert.deepEqual(p.writes, []);
    const result = p.request({ action: 'capture', key: 'Ctrl+D' });
    assert.equal(result.captureWarning, undefined);
    assert.equal(p.messages.at(-1).key, 'Ctrl+D');
  }
});

test('normal capture, disabled capture and other actions keep existing behavior', () => {
  const p = settings();
  assert.equal(p.request({ action: 'capture', key: 'Ctrl+Shift+C' }).capture, 'Ctrl+Shift+C');
  assert.equal(p.messages.at(-1).key, 'Ctrl+Shift+C');
  assert.equal(p.request({ action: 'capture', key: '' }).capture, '');
  assert.equal(p.messages.at(-1).key, '');
  assert.equal(p.request({ action: 'market', key: 'Ctrl+C' }).market, 'Ctrl+C');
});
