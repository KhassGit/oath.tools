import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import launch from '../personal/startupLaunch.cjs';

const { appRelaunchArgs } = launch;
const mainUrl = new URL('../main.cjs', import.meta.url);
const mainSource = await readFile(mainUrl, 'utf8');
const require = createRequire(mainUrl);

function startupPath({ argv = [], packaged = true, platform = 'win32', forwarded } = {}) {
  const calls = [];
  let onSecondInstance;
  let ready;
  const continueOpening = new Error('continued normal startup');
  const app = {
    isPackaged: packaged,
    commandLine: { hasSwitch: () => false },
    setAppUserModelId() {},
    once() {},
    getPath: () => 'profile',
    requestSingleInstanceLock: () => true,
    on(event, handler) {
      if (event === 'second-instance') onSecondInstance = handler;
    },
    whenReady: () => ({
      then(fn) {
        ready = fn;
      },
    }),
  };
  const requireStub = (name) => {
    switch (name) {
      case 'electron':
        return { app, protocol: { registerSchemesAsPrivileged() {} } };
      case './local-game-art.cjs':
        return { registerGameArt: () => calls.push('game art') };
      case './updater.cjs':
        return { startup: async () => (calls.push('blocking update'), true) };
      case './personal/startupUpdateProgress.cjs':
        return { startupProgress: () => (calls.push('update UI'), { show() {} }) };
      case './official-game-art.cjs':
        throw continueOpening;
      default:
        return require(name);
    }
  };
  runInNewContext(mainSource, {
    require: requireStub,
    process: { argv: ['oath.tools.exe', ...argv], platform, env: {} },
    AbortController,
    __dirname: 'desktop',
  });
  if (forwarded) onSecondInstance(null, ['oath.tools.exe', ...forwarded]);
  return ready().then(
    () => calls,
    (err) => {
      assert.equal(err, continueOpening);
      calls.push('continue opening');
      return calls;
    },
  );
}

test('normal launch and look-alike flags still use the blocking startup updater', async () => {
  for (const argv of [[], ['updated'], ['--updated=false'], ['--updates'], ['--UPDATED']]) {
    assert.deepEqual(await startupPath({ argv }), ['update UI', 'blocking update']);
  }
  assert.deepEqual(await startupPath({ forwarded: ['--updated'] }), [
    'update UI',
    'blocking update',
  ]);
});

test('only an exact packaged Windows installer relaunch skips the blocking startup updater', async () => {
  assert.deepEqual(await startupPath({ argv: ['--updated'] }), ['continue opening']);
  for (const config of [{ packaged: false }, { platform: 'linux' }]) {
    assert.deepEqual(await startupPath({ argv: ['--updated'], ...config }), [
      'update UI',
      'blocking update',
    ]);
  }
  assert.match(mainSource, /updater\.setup\(/);
});

test('initial and forwarded build links still open without waiting for an update', async () => {
  assert.deepEqual(
    await startupPath({ argv: ['oathtools://build/am2-sc-trade/0123456789abcdef'] }),
    ['continue opening'],
  );
  assert.deepEqual(
    await startupPath({ forwarded: ['oathtools://build/am2-sc-trade/0123456789abcdef'] }),
    ['continue opening'],
  );
});

test('future app-initiated relaunches do not inherit the installer marker or lose other options', () => {
  assert.deepEqual(
    appRelaunchArgs(['oath.tools.exe', '--disable-gpu', '--updated', '--user-data-dir=profile']),
    ['--disable-gpu', '--user-data-dir=profile'],
  );
});
