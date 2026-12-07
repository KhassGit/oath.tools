import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharing from '../personal/installerSharing.cjs';
import language from '../personal/systemLanguage.cjs';

function fixture(t) {
  const local = mkdtempSync(path.join(tmpdir(), 'oath-installer-sharing-'));
  t.after(() => rmSync(local, { recursive: true, force: true }));
  const user = path.join(local, 'profile');
  mkdirSync(user);
  mkdirSync(path.join(local, 'oath.tools'));
  const marker = path.join(local, 'oath.tools', sharing.INSTALLER_CHOICE_FILE);
  const state = path.join(user, 'usage.json');
  return { local, user, marker, state };
}

test('sharing is off without an installer decision, and cannot be enabled by a later marker', (t) => {
  const { local, user, marker } = fixture(t);
  assert.equal(sharing.loadUsageSettings(user, local).enabled, false);
  writeFileSync(marker, '1');
  assert.equal(sharing.loadUsageSettings(user, local).enabled, false);
  assert.equal(existsSync(marker), false);
});

for (const [choice, enabled] of [
  ['1', true],
  ['0', false],
  ['yes', false],
]) {
  test('a fresh app consumes the installer choice ' + choice + ' once', (t) => {
    const { local, user, marker } = fixture(t);
    writeFileSync(marker, choice);
    assert.equal(sharing.loadUsageSettings(user, local).enabled, enabled);
    assert.equal(existsSync(marker), false);
    assert.equal(sharing.loadUsageSettings(user, local).enabled, enabled);
  });
}

test('an unchecked reinstall does not reset a previous decision', (t) => {
  const { local, user, marker, state } = fixture(t);
  writeFileSync(state, JSON.stringify({ enabled: true, telemetryRevision: 3, id: 'existing' }));
  writeFileSync(marker, '0');
  assert.deepEqual(sharing.loadUsageSettings(user, local), {
    enabled: true,
    telemetryRevision: 3,
    id: 'existing',
  });
  assert.equal(existsSync(marker), false);
});

test('legacy limited or corrupt state cannot opt in via a pending installer marker', (t) => {
  const { local, user, marker, state } = fixture(t);
  writeFileSync(state, JSON.stringify({ enabled: true, telemetryRevision: 1, shareHero: false }));
  writeFileSync(marker, '1');
  assert.equal(sharing.loadUsageSettings(user, local).enabled, false);
  writeFileSync(state, '{');
  writeFileSync(marker, '1');
  assert.equal(sharing.loadUsageSettings(user, local).enabled, false);
});

test('the Windows language tags resolve to supported UI languages', () => {
  for (const [tag, expected] of Object.entries({
    'en-US': 'en',
    'en-GB': 'en',
    'ru-RU': 'ru',
    'zh-CN': 'zh',
    'zh-Hans-SG': 'zh',
    'zh-Hant-TW': 'zh',
    'ko-KR': 'ko',
    'de-DE': 'en',
    '': 'en',
  })) {
    assert.equal(language.resolveUiLanguage('', tag), expected, tag);
  }
});

test('saved app language wins, but an invalid preference does not mask Windows', () => {
  assert.equal(language.resolveUiLanguage('ko', 'en-US'), 'ko');
  assert.equal(language.resolveUiLanguage('not-a-language', 'zh-CN'), 'zh');
});
