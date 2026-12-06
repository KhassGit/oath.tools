import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm, rmdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import log from '../personal/log.cjs';
import { lootEstimate, unassignedWalletObservations } from '../personal/lootEstimate.mjs';
import { pinnacleFragmentName } from '../personal/pinnacleFragments.mjs';

const id = 'pinnacle:last_jarl';
const own = (time, text) => '[2026.12.06-' + time + '][772]LogBrokenOath: Display: ' + text;
const now = new Date(2026, 11, 6, 12, 42, 30).getTime();

test('Catacombs pickup, reward and wallet evidence are not counted twice', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'oath-cata-pickup-'));
  const file = join(dir, 'fixture.log');
  t.after(async () => {
    await rm(file, { force: true });
    await rmdir(dir);
  });
  await writeFile(
    file,
    [
      ' '.repeat(512),
      own('12.39.35:001', 'TelLevel72: zone_enter L_Zone_Rift'),
      own('12.39.36:001', "Zone: SetZone 'The Ancient Catacombs' (rift):"),
      own('12.40.29:562', 'QhikPick113: card 3 paid oath: oathsteel x6'),
      own('12.41.06:005', 'Pinnacle91: fragment last_jarl dropped under its beam'),
      own('12.41.08:186', 'UXQ r60: Dragonling grabs oathcinder:1 gold - pickup_gold'),
      own('12.41.08:230', 'Pinnacle91: fragment landed - last_jarl'),
      own('12.41.08:230', 'Pinnacle91: +1 last_jarl (pickup) - 2 held, whole 0'),
      own('12.41.09:592', "RunPayT5: end card 'Paid: 1 Pinnacle Fragment · 8 Oathsteel'"),
      own('12.41.59:701', 'Pouch79: oathsteel 16 -> 24 (+8)'),
      own('12.41.59:701', 'Pouch79: oathcinder 13 -> 17 (+4)'),
      own('12.42.19:001', 'Telemetry: zone_exit Rift reason clear').replace('Display: ', ''),
      own('12.42.19:002', 'Telemetry: zone_exit clock session wall_s 160').replace('Display: ', ''),
      own('12.42.20:001', 'Pinnacle91: +1 last_jarl (pickup) - 3 held, whole 1'),
      '',
    ].join('\n'),
  );
  const state = { sessions: {} };
  assert.equal(await log.ingest(file, state), true);
  assert.equal(await log.ingest(file, state), false);
  const [session] = Object.values(state.sessions);
  const farm = session.farm;
  const minute = Date.UTC(2026, 11, 6, 12, 41) / 60000;
  assert.equal(farm.itemMinutes[minute][id], 1);
  assert.equal(session.visits[0].pickups.valuedItems[id], 1);
  assert.equal(session.lootEvents.filter((row) => row.id === id).length, 1);
  assert.equal(farm.coins.oathsteel.gain, 6);
  assert.equal(farm.coins.oathcinder.gain, 1);
  assert.deepEqual(
    unassignedWalletObservations([farm], now).map(({ id, amount }) => [id, amount]),
    [
      ['oathcinder', 4],
      ['oathsteel', 8],
    ],
  );
  const estimate = lootEstimate(
    [farm],
    { manual: true, items: { [id]: { rate: 9000 } } },
    undefined,
    now,
  );
  assert.equal(estimate.rows.find((row) => row.id === id).rate, null);
  assert.equal(estimate.rows.find((row) => row.id === id).hour, 1);
  assert.equal(pinnacleFragmentName(id, 'en'), 'Rune of the Jarl');

  // Retained logs backfill the new item category without changing wallet totals.
  session.itemVersion = 1;
  session.visitVersion = 17;
  delete farm.itemMinutes;
  assert.equal(await log.ingest(file, state), true);
  assert.equal(await log.ingest(file, state), false);
  assert.equal(farm.itemMinutes[minute][id], 1);
  assert.equal(session.visits[0].pickups.valuedItems[id], 1);
  assert.equal(farm.coins.oathsteel.gain, 6);
  assert.equal(farm.coins.oathcinder.gain, 1);
});
