const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { test } = require('node:test');
const { scannerRecovery } = require('../personal/scannerRecovery.cjs');

function fixture() {
  const children = [];
  const scheduled = [];
  const failures = [];
  const disconnected = [];
  let stopping = false;
  const start = scannerRecovery({
    spawn() {
      const child = Object.assign(new EventEmitter(), {
        pid: children.length + 1,
        stdin: new EventEmitter(),
        exitCode: null,
        signalCode: null,
      });
      children.push(child);
      return child;
    },
    connect: (child, live) => {
      child.live = live;
    },
    disconnect: (child) => disconnected.push(child),
    failed: (error) => failures.push(error),
    stopping: () => stopping,
    schedule: (callback, delay) => scheduled.push({ callback, delay }),
  });
  const exit = (child) => {
    child.exitCode = 1;
    child.emit('exit', 1, null);
  };
  return {
    children,
    scheduled,
    failures,
    disconnected,
    start,
    exit,
    stop: () => {
      stopping = true;
    },
  };
}

test('restarts once after the dead scanner closes and ignores its later messages', () => {
  const f = fixture();
  f.start();
  f.start();
  const [first] = f.children;
  assert.equal(first.live(), true);
  first.stdin.emit('error', new Error('EPIPE'));
  f.exit(first);
  assert.equal(first.live(), false);
  assert.equal(f.scheduled.length, 0);
  first.emit('close');
  first.emit('close');
  assert.deepEqual(f.disconnected, [first]);
  assert.equal(f.scheduled.length, 1);
  assert.equal(f.scheduled[0].delay, 350);
  f.scheduled[0].callback();
  const [, next] = f.children;
  assert.equal(first.live(), false);
  assert.equal(next.live(), true);
  f.exit(next);
  next.emit('close');
  assert.equal(f.scheduled.length, 1);
  assert.equal(f.failures.length, 1);
});

test('quit suppresses a replacement before or during a pending restart', () => {
  for (const beforeClose of [true, false]) {
    const f = fixture();
    f.start();
    if (beforeClose) f.stop();
    f.children[0].emit('close');
    f.stop();
    for (const { callback } of f.scheduled) callback();
    assert.equal(f.children.length, 1);
    assert.equal(f.failures.length, 0);
    assert.equal(f.children[0].live(), false);
  }
});

test('spawn errors and replay exits surface once without a retry', () => {
  for (const launchError of [true, false]) {
    const f = fixture();
    f.start(launchError);
    const [child] = f.children;
    const error = launchError ? new Error('ENOENT') : undefined;
    if (launchError) {
      child.pid = undefined;
      child.emit('error', error);
    } else f.exit(child);
    child.emit('close');
    assert.deepEqual(f.failures, [error]);
    assert.equal(f.scheduled.length, 0);
  }
});
