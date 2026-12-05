const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  createLoginStartup,
  loginStartupName,
  isLoginStartupUninstall,
} = require('../personal/loginStartup.cjs');

const executable = 'C:\\Users\\Player\\AppData\\Local\\Programs\\oath.tools\\oath.tools.exe';
const entry = {
  scope: 'user',
  name: loginStartupName(executable),
  path: executable,
  args: [],
  enabled: true,
};

function setup(items = [], options, behavior) {
  let registry = [...items];
  const calls = [];
  const app = {
    isPackaged: true,
    // Electron 45 returns launchItems for the queried executable path only.
    getLoginItemSettings({ path, args }) {
      assert.deepEqual(args, []);
      return {
        launchItems: registry.filter((item) => item.path.toLowerCase() === path.toLowerCase()),
      };
    },
    setLoginItemSettings(value) {
      calls.push(value);
      if (behavior === 'blocked') return;
      registry = registry.filter((item) => item.scope !== 'user' || item.name !== value.name);
      if (value.openAtLogin)
        registry.push({
          scope: 'user',
          name: value.name,
          path: value.path,
          args: value.args,
          enabled: value.enabled,
        });
    },
  };
  return {
    calls,
    app,
    entries: () => registry,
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

test('stable copy name handles case, slashes, dot segments, and extended path prefix', () => {
  const native = String.raw`C:\Users\Player\AppData\Local\Programs\oath.tools\oath.tools.exe`;
  const aliases = [
    String.raw`c:\USERS\PLAYER\AppData\Local\Programs\.\oath.tools\oath.tools.exe`,
    'C:/Users/Player/AppData/Local/Programs/oath.tools/oath.tools.exe',
    String.raw`\\?\C:\Users\Player\AppData\Local\Programs\oath.tools\oath.tools.exe`,
  ];
  for (const alias of aliases) assert.equal(loginStartupName(alias), loginStartupName(native));
  assert.equal(
    loginStartupName(String.raw`\\server\Share\App\oath.tools.exe`),
    loginStartupName(String.raw`\\?\UNC\server\Share\App\oath.tools.exe`),
  );
  assert.match(loginStartupName(native), /^oath\.tools \([0-9a-f]{16}\)$/);
});

test('native filtered reads cannot overwrite another copy or change its Task Manager opt-out', () => {
  const otherExe = String.raw`C:\Portable\oath.tools.exe`;
  const other = { ...entry, path: otherExe, name: loginStartupName(otherExe), enabled: false };
  const old = { ...other, name: 'dev.khassgit.oathpricecheck', enabled: true };
  const { setting, entries, calls, app } = setup([other, old]);
  assert.notEqual(other.name, entry.name);
  assert.deepEqual(setting(), { available: true, checked: false, failed: false });
  assert.deepEqual(entries(), [other, old]);
  assert.equal(calls.length, 0);
  assert.equal(setting(true).checked, true);
  assert.deepEqual(entries(), [other, old, entry]);
  const portableSetting = createLoginStartup(app, { platform: 'win32', executable: otherExe });
  assert.equal(portableSetting().checked, false);
  assert.equal(setting(false).checked, false);
  assert.deepEqual(entries(), [other, old]);
});

test('uninstall CLI is fixed, argument-free and removes only its own entry', () => {
  assert.equal(isLoginStartupUninstall([executable, '--remove-own-login-item']), true);
  for (const args of [
    [executable],
    [executable, '--updated'],
    [executable, '--remove-own-login-item', 'other.exe'],
    [executable, '--remove-own-login-item=other.exe'],
  ])
    assert.equal(isLoginStartupUninstall(args), false);
  const ownOff = { ...entry, enabled: false };
  const other = { ...entry, path: String.raw`C:\Portable\oath.tools.exe` };
  other.name = loginStartupName(other.path);
  const { setting, entries } = setup([ownOff, other]);
  assert.deepEqual(setting(false), { available: true, checked: false, failed: false });
  assert.deepEqual(entries(), [other]);
});
