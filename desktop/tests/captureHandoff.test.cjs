const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const { createCaptureHandoff } = require('../personal/captureHandoff.cjs');

const main = fs.readFileSync(path.join(__dirname, '../main.cjs'), 'utf8');
const start = main.indexOf('    function scannerLine(line) {');
const end = main.indexOf("      if (data.kind === 'market-lots'", start);
assert.ok(start >= 0 && end > start);

function overlay(open = true) {
  let visible = open;
  let restored = 0;
  let minimized = false;
  const messages = [];
  const writes = [];
  const ctx = {
    captureHandoff: createCaptureHandoff(),
    win: {
      isDestroyed: () => false,
      isVisible: () => visible,
      isMinimized: () => minimized,
      hide: () => {
        visible = false;
      },
      showInactive: () => {
        visible = true;
        restored++;
      },
    },
    worker: { stdin: { writable: true, write: (line) => writes.push(JSON.parse(line)) } },
    activeGameSearch: undefined,
    send: (msg) => messages.push(msg.kind),
    latestScanFailure: {},
    reportPayload: {},
  };
  const scannerLine = vm.runInNewContext(main.slice(start, end) + '}\nscannerLine;', ctx);
  const event = (kind, id) => scannerLine(JSON.stringify({ kind, id }));
  return {
    prepare: (id) => event('prepare-capture', id),
    expire: (id) => event('capture-expired', id),
    cancel: ctx.captureHandoff.cancel,
    minimize: () => {
      minimized = true;
    },
    search: () => {
      ctx.activeGameSearch = {};
    },
    displayed: () => visible,
    restored: () => restored,
    messages,
    writes,
  };
}

test('matched expiry restores only a previously visible overlay, without focus or another copy', () => {
  for (const wasOpen of [true, false]) {
    const p = overlay(wasOpen);
    p.prepare(1);
    assert.equal(p.displayed(), false);
    p.expire(1);
    p.expire(1);
    assert.equal(p.restored(), Number(wasOpen));
    assert.deepEqual(p.messages, ['capture-expired']);
    assert.deepEqual(p.writes, [{ type: 'capture-ready', id: 1, waitForGame: wasOpen }]);
  }
});

test('superseded and cancelled expirations are silent', () => {
  const p = overlay();
  p.prepare(2);
  p.prepare(3);
  p.expire(2);
  p.cancel();
  p.expire(3);
  assert.deepEqual(p.messages, []);
  assert.equal(p.restored(), 0);
});

test('a native search or minimize prevents expired capture from restoring the window', () => {
  const a = overlay();
  a.prepare(5);
  a.search();
  a.expire(5);
  a.prepare(6);
  assert.deepEqual(a.messages, []);
  assert.equal(a.restored(), 0);
  assert.equal(a.writes.length, 1);
  const b = overlay();
  b.prepare(7);
  b.minimize();
  b.expire(7);
  assert.equal(b.restored(), 0);
});
