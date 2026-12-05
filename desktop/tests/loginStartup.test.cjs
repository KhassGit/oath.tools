const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createLoginStartup } = require('../personal/loginStartup.cjs');

const executable = 'C:\\Users\\Player\\AppData\\Local\\Programs\\oath.tools\\oath.tools.exe';
const entry = {
  scope: 'user',
  name: 'dev.khassgit.oathpricecheck',
  path: executable,
  args: [],
  enabled: true,
};

function setup(items = [], options, behavior) {
  let launchItems = items;
  const calls = [];
  const app = {
    isPackaged: true,
    getLoginItemSettings(query) {
      assert.deepEqual(query, { path: executable, args: [] });
      return { launchItems };
    },
    setLoginItemSettings(value) {
      calls.push(value);
      if (behavior === 'blocked') return;
      launchItems = value.openAtLogin ? [entry] : [];
    },
  };
  return {
    calls,
    setting: createLoginStartup(app, { platform: 'win32', executable, ...options }),
  };
}

test('fresh install is off and reading existing state never writes', () => {
  const { setting, calls } = setup();
  assert.deepEqual(setting(), { available: true, checked: false, failed: false });
  setting(false);
  assert.deepEqual(calls, []);
  const existing = setup([entry]);
  assert.equal(existing.setting().checked, true);
  assert.deepEqual(existing.calls, []);
});

test('explicit opt-in registers the packaged executable and opt-out removes it', () => {
  const { setting, calls } = setup();
  assert.equal(setting(true).checked, true);
  assert.equal(setting(false).checked, false);
  assert.deepEqual(calls, [
    { ...{ path: executable, args: [], name: entry.name }, openAtLogin: true, enabled: true },
    { ...{ path: executable, args: [], name: entry.name }, openAtLogin: false, enabled: false },
  ]);
});

test('reads actual Windows enabled state and reports refused writes', () => {
  const { setting } = setup([{ ...entry, enabled: false }], {}, 'blocked');
  assert.equal(setting().checked, false);
  assert.deepEqual(setting(true), { available: true, checked: false, failed: true });
  const retained = setup([entry], {}, 'blocked');
  assert.deepEqual(retained.setting(false), { available: true, checked: true, failed: true });
});

test('does not edit a machine entry, an entry with other arguments or a foreign key', () => {
  for (const other of [
    { ...entry, scope: 'machine' },
    { ...entry, name: 'Other application' },
    { ...entry, args: ['--something-else'] },
  ]) {
    const { setting, calls } = setup([other]);
    assert.equal(setting().checked, false);
    setting(false);
    assert.deepEqual(calls, []);
  }
});

test('does not make native calls for tests, dev executable or non-Windows', () => {
  const unavailable = { available: false, checked: false, failed: false };
  for (const options of [
    { testMode: true },
    { platform: 'linux' },
    { executable: 'C:\\Electron\\electron.exe' },
  ]) {
    const { setting, calls } = setup([], options);
    assert.deepEqual(setting(true), unavailable);
    assert.deepEqual(calls, []);
  }
  assert.deepEqual(
    createLoginStartup({ isPackaged: false }, { platform: 'win32', executable })(true),
    unavailable,
  );
});
