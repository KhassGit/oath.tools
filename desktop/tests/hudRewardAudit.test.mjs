import assert from 'node:assert/strict';
import test from 'node:test';
import { appendFile, mkdtemp, rm, rmdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import audit from '../personal/rewardAudit.cjs';
import log from '../personal/log.cjs';

const own = (text) => '[2026.12.06-03.16.53:163][826]LogBrokenOath: Display: ' + text;
const now = () => 60000;

test('unrecognized own Rift grant candidates are flagged, not counted as currency', () => {
  const farm = { open: 1000, coins: {} };
  const lines = [
    own('Delve98: depth cache opened - unknown_new_currency x5'),
    own('QhikPick115: card 2 paid oath: format changed'),
    own('QhikPick115: card 2 paid a_new_reward_kind: unsupported'),
  ];
  for (const line of lines) audit.recordRewardFormat(farm, line, now, () => null);
  assert.deepEqual(farm, { open: 1000, coins: {}, rewardWarnings: { depthCache: 1, oathCard: 2 } });
  assert.equal(JSON.stringify(farm).includes('unknown_new_currency'), false);
});

test('previews, chat, outside-Rift events and known non-wallet rewards are not warnings', () => {
  const farm = { open: 1000 };
  const text = 'Delve89: depth cache opened - unsupported';
  const lines = [
    own('Delve89: depth cache chest at (0, 0, 0) holds gloomsilver:3'),
    own('QhikPick113: picked card 1 of 3'),
    ...['core', 'gnome_key', 'rune'].map((kind) => own('QhikPick113: card 1 paid ' + kind + ': 1')),
    'LogChat: Other player: ' + own(text),
    own('COOP: other hero said ' + text),
    own('Pouch79: gloomsilver 10 -> 13 (+3)'),
  ];
  for (const line of lines) audit.recordRewardFormat(farm, line, now, () => null);
  audit.recordRewardFormat(
    farm,
    own(text),
    () => null,
    () => null,
  );
  audit.recordRewardFormat({}, own(text), now, () => null);
  assert.deepEqual(farm, { open: 1000 });
});

test('recognized grammar stays quiet independently of duplicate suppression; counters are capped', () => {
  const farm = { open: 1000, rewardWarnings: { depthCache: 998 } };
  const recognized = own('Delve89: depth cache opened - gloomsilver:3') + '\r';
  let calls = 0;
  audit.recordRewardFormat(farm, recognized, now, (line) => {
    calls++;
    assert.equal(line, recognized);
    return [['gloomsilver', 3]];
  });
  assert.equal(calls, 1);
  assert.deepEqual(farm.rewardWarnings, { depthCache: 998 });
  for (let n = 0; n < 6; n++)
    audit.recordRewardFormat(
      farm,
      own('Delve89: depth cache opened - unsupported'),
      now,
      () => null,
    );
  assert.deepEqual(farm.rewardWarnings, { depthCache: 999 });
});

test('log ingestion counts a recognized grant and warns once for a complete unknown line', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'oath-reward-audit-'));
  const file = join(directory, 'fixture.log');
  t.after(async () => {
    await rm(file, { force: true });
    await rmdir(directory);
  });
  const state = { sessions: {} };
  await writeFile(
    file,
    ' '.repeat(512) +
      '\n' +
      own('TelLevel72: zone_enter L_Zone_Rift') +
      '\r\n' +
      own('Delve89: depth cache opened - gloomsilver:3') +
      '\r\n' +
      own('QhikPick114: card 2 paid oath: new format'),
  );
  assert.equal(await log.ingest(file, state), true);
  const [{ farm }] = Object.values(state.sessions);
  assert.equal(farm.coins.gloomsilver.gain, 3);
  assert.equal(farm.rewardWarnings, undefined);
  await appendFile(file, '\r\n');
  assert.equal(await log.ingest(file, state), true);
  assert.equal(await log.ingest(file, state), false);
  assert.deepEqual(farm.rewardWarnings, { oathCard: 1 });
  assert.equal(farm.coins.gloomsilver.gain, 3);
  assert.equal(JSON.stringify(farm).includes('new format'), false);
});
