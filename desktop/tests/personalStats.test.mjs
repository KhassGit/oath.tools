import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, appendFile, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import log from '../personal/log.cjs';

test('rotated and partially written game logs count wallet changes once across restarts', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'oath-ledger-'));
  try {
    const f = path.join(dir, 'BrokenOath.log'),
      state = { sessions: {} };
    const event =
      '[2026.12.01-01.02.03:123][ 1]LogBrokenOath: Display: Pouch79: gold 10 -> 17 (+7)';
    await writeFile(f, 'x'.repeat(512) + '\n' + event);
    await log.ingest(f, state);
    await appendFile(f, '\n');
    await log.ingest(f, state);
    const restart = JSON.parse(JSON.stringify(state)),
      backup = f + '.bak';
    await rename(f, backup);
    await log.ingest(backup, restart);
    assert.deepEqual(Object.values(restart.sessions)[0].coins.gold, { gain: 7, spent: 0 });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
import { income, rivenRate } from '../personal/income.mjs';

test('income uses current cross-rates, positive receipts and actual log duration', () => {
  const s = {
    start: 0,
    end: 1800000,
    complete: true,
    coins: { ember: { gain: 100, spent: 80 }, rivenstone: { gain: 1 }, gold: { gain: 900 } },
    minutes: { 1: { ember: 100 }, 3: { rivenstone: 1, gold: 900 } },
  };
  const value = income([s], { ember: { rate: 2 }, rivenstone: { buy: 100, rate: 100 } });
  assert.equal(value.total, 3);
  assert.equal(value.perHour, 6);
  assert.deepEqual(value.missing, ['gold']);
  assert.equal(value.points.at(-1)[1], 3);
  assert.equal(rivenRate('gold', { rivenstone: { goldAsk: 5000000 } }), 1 / 5000000);
  assert.equal(
    income([{ ...s, complete: false }], { rivenstone: { buy: 100, rate: 100 } }).perHour,
    null,
  );
  assert.equal(rivenRate('ember', {}), null);
});

test('income distinguishes missing receipts from a completed session with zero pickups', () => {
  const session = { start: 0, end: 60000, complete: true };
  assert.deepEqual(income(undefined, undefined), {
    total: null,
    perHour: null,
    points: [],
    missing: [],
  });
  assert.equal(income([session], null, 'gold').total, null);
  assert.equal(income([{ ...session, coins: {} }], null, 'gold').total, 0);
  const partial = { ...session, complete: false, coins: { cog: { gain: 2 } } };
  assert.equal(income([partial], null, 'gold').total, null);
  assert.equal(income([partial], null, 'cog').total, 2);
  assert.equal(income([{ ...partial, complete: true }], null, 'gold').total, 0);
  const receipts = income(
    [{ ...session, coins: { rivenstone: { gain: 2 }, gold: { gain: 4 } } }],
    null,
  );
  assert.equal(receipts.total, 2);
  assert.deepEqual(receipts.missing, ['gold']);
});

test('legacy saved totals are retained while reconstructing minute history', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'oath-income-'));
  try {
    const f = path.join(dir, 'game.log'),
      state = { sessions: {} };
    await writeFile(
      f,
      'x'.repeat(512) +
        '\n[2026.12.01-02.00.00:000]LogBrokenOath: Display: Pouch79: ember 2 -> 5 (+3)\n',
    );
    await log.ingest(f, state);
    const s = Object.values(state.sessions)[0];
    delete s.minutes;
    delete s.timelineOffset;
    await appendFile(
      f,
      '[2026.12.01-02.30.00:000]LogBrokenOath: Display: Pouch79: ember 5 -> 10 (+5)\n',
    );
    await log.ingest(f, state);
    await log.ingest(f, state);
    assert.equal(s.coins.ember.gain, 8);
    assert.deepEqual(
      Object.values(s.minutes).map((v) => v.ember),
      [3, 5],
    );
    assert.equal(s.end - s.start, 1800000);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
import mapFarm from '../personal/mapFarm.cjs';
test('only evidenced map pickups enter HUD income even when a sale occurs inside the map', () => {
  const f = mapFarm.newMap(),
    run = (at, line) => mapFarm.recordMap(f, line, () => at);
  run(0, 'TelLevel72: zone_enter L_Riftmap level 1');
  run(100, 'UXQ r60: Dragonling grabs oathsteel:5 gold - pickup_gold');
  run(1000, 'TelLevel72: zone_enter L_Zone_Rift level 90');
  run(2000, 'UXQ r60: Dragonling grabs gold:40 gold - pickup_gold');
  run(2100, 'UXQ r60: gold 40 walked over at 68 cm (no slide), pickup_gold');
  run(2200, 'UXQ r60: Dragonling grabs oathsteel:2 gold - pickup_gold');
  run(2300, 'Pouch79: rivenstone 5 -> 105 (+100)');
  run(61000, 'Telemetry: zone_exit Rift reason leave deaths 0');
  run(62000, 'UXQ r60: Dragonling grabs oathsteel:500 gold - pickup_gold');
  assert.equal(f.duration, 60000);
  assert.deepEqual(f.coins, { gold: { gain: 40, spent: 0 }, oathsteel: { gain: 2, spent: 0 } });
  assert.equal(
    income([{ ...f, complete: true }], {
      rivenstone: { buy: 100, rate: 100 },
      oathsteel: { rate: 50 },
    }).perHour,
    60,
  );
});

test('personal map drops require a matching pouch credit and exclude earlier pet pickups', () => {
  const f = mapFarm.newMap();
  const run = (line) => mapFarm.recordMap(f, line, () => 1000);
  run('TelLevel72: zone_enter L_Zone_Rift');
  run('COOP: my drop 8 gloomsilver:1 from the host');
  run('COOP: my drop 8 gloomsilver:1 from the host');
  assert.equal(f.coins.gloomsilver, undefined);
  run('UXQ r60: Dragonling grabs gloomsilver:1 gold - pickup_gold');
  run('Pouch79: gloomsilver 9 -> 11 (+2)');
  run('Pouch79: gloomsilver 11 -> 111 (+100)');
  assert.equal(f.coins.gloomsilver.gain, 2);
  run('COOP: my drop 4 500 from the host');
  run('Pouch79: gold 80 -> 580 (+500)');
  assert.equal(f.coins.gold.gain, 500);
  run('COOP: my drop 8 gloomsilver:1 from the host');
  run('Telemetry: zone_exit Rift reason leave');
  run('Pouch79: gloomsilver 111 -> 112 (+1)');
  assert.equal(f.coins.gloomsilver.gain, 2);
});

test('a solo pet pickup cannot consume a later co-op wallet confirmation', () => {
  const farm = mapFarm.newMap();
  const run = (line) => mapFarm.recordMap(farm, line, () => 1000);
  run('TelLevel72: zone_enter L_Zone_Rift');
  run('UXQ r60: Dragonling grabs gloomsilver:3 gold - pickup_gold');
  run('COOP: my drop 8 gloomsilver:2 from the host');
  run('Pouch79: gloomsilver 3 -> 5 (+2)');
  assert.equal(farm.coins.gloomsilver.gain, 5);
});
test('split wallet updates preserve outstanding silver drops across spending', () => {
  const farm = mapFarm.newMap();
  const run = (line) => mapFarm.recordMap(farm, line, () => 1000);
  run('TelLevel72: zone_enter L_Zone_Rift');
  run('COOP: my drop 8 gloomsilver:3 from the host');
  run('Pouch79: gloomsilver 10 -> 11 (+1)');
  run('Pouch79: gloomsilver 11 -> 9 (-2)');
  run('Pouch79: gloomsilver 9 -> 11 (+2)');
  assert.equal(farm.coins.gloomsilver.gain, 3);
});

test('named map pickups appear only on collection and leave currency income intact', () => {
  const f = mapFarm.newMap();
  const run = (text) => mapFarm.recordMap(f, text, () => 2000);
  run('TelLevel72: zone_enter L_Zone_Rift');
  run('COOP: my drop (gear) from the host');
  assert.equal(f.lastItem, undefined);
  run('Reveal93: picked up idol_brokkrs_whetstone Roll 69% (3 ranged line(s))');
  assert.equal(f.lastItem.roll, '69');
  run('UXQ r60: Dragonling grabs rune_thurs gold - pickup_gold');
  assert.equal(f.lastItem.id, 'rune_thurs');
  run('RedShards251: thornwake picked up, 2 held');
  assert.equal(f.lastItem.shard, true);
  assert.deepEqual(f.coins, {});
});

async function writeWalletFixture(file, currency, n) {
  const word = (v) => {
    const b = Buffer.alloc(4);
    b.writeInt32LE(v);
    return b;
  };
  const name = (s) => Buffer.concat([word(s.length + 1), Buffer.from(s + '\0')]);
  const payload = Buffer.concat([word(0), word(1), name(currency), word(n)]);
  await writeFile(
    file,
    Buffer.concat([
      name('WalletMats'),
      name('MapProperty'),
      word(2),
      name('NameProperty'),
      word(0),
      name('IntProperty'),
      word(0),
      word(payload.length),
      Buffer.alloc(1),
      payload,
    ]),
  );
  const { utimes } = await import('node:fs/promises');
  await utimes(file, n, n);
}

test('saved wallet confirms the 25 to 26 silver pickup once before the pouch log arrives', async () => {
  const { checkSavedWallet } = await import('../personal/savedWallet.cjs');
  const dir = await mkdtemp(path.join(tmpdir(), 'oath-wallet-'));
  const saveSilver = (n) => writeWalletFixture(path.join(dir, 'stash.sav'), 'gloomsilver', n);
  try {
    const farm = mapFarm.newMap(),
      s = { stashFile: 'stash', farm, offset: 1, mapOffset: 1, end: 100 };
    const run = (text) => mapFarm.recordMap(farm, text, () => 100);
    run('TelLevel72: zone_enter L_Zone_Rift');
    farm.coins.gloomsilver = { gain: 25, spent: 0 };
    await saveSilver(72);
    await checkSavedWallet(dir, s, mapFarm.credit);
    run('COOP: my drop 8 gloomsilver:1 from the host');
    await saveSilver(73);
    await checkSavedWallet(dir, s, mapFarm.credit);
    assert.equal(farm.coins.gloomsilver.gain, 26);
    run('Pouch79: gloomsilver 72 -> 73 (+1)');
    await saveSilver(99);
    await checkSavedWallet(dir, s, mapFarm.credit);
    assert.equal(farm.coins.gloomsilver.gain, 26);
    s.hudFarm = mapFarm.newMap();
    const local = new Date(99500);
    const pulseAt = Date.UTC(
      local.getFullYear(),
      local.getMonth(),
      local.getDate(),
      local.getHours(),
      local.getMinutes(),
      local.getSeconds(),
      local.getMilliseconds(),
    );
    for (const f of [farm, s.hudFarm]) {
      mapFarm.recordMap(f, 'TelLevel72: zone_enter L_Zone_Rift', () => 100);
      mapFarm.recordMap(
        f,
        'PopMat32: first gloomsilver = Inventory glyph pulse, no toast',
        () => pulseAt,
      );
    }
    s.end = pulseAt + 60000;
    await saveSilver(100);
    await checkSavedWallet(dir, s, mapFarm.credit);
    await saveSilver(101);
    await checkSavedWallet(dir, s, mapFarm.credit);
    assert.equal(farm.coins.gloomsilver.gain, 27);
    assert.equal(s.hudFarm.coins.gloomsilver.gain, 1);
    assert.equal(s.hudFarm.minutes[Math.floor(pulseAt / 60000)].gloomsilver, 1);
    assert.equal(s.hudFarm.minutes[Math.floor(s.end / 60000)], undefined);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('HUD materials reconcile one pet pickup and five saved pickups before a delayed pouch update', async () => {
  const { checkSavedWallet } = await import('../personal/savedWallet.cjs');
  const { default: currencies } = await import('../personal/currencies.json', {
    with: { type: 'json' },
  });
  const dir = await mkdtemp(path.join(tmpdir(), 'oath-materials-'));
  try {
    for (const id of currencies.filter((coin) => coin !== 'gold')) {
      const file = path.join(dir, 'stash.sav');
      const farm = mapFarm.newMap(),
        hudFarm = mapFarm.newMap();
      const session = { farm, hudFarm, stashFile: 'stash', mapOffset: 1, offset: 1, end: 100 };
      const run = (line) => {
        for (const target of [farm, hudFarm]) mapFarm.recordMap(target, line, () => 100);
      };
      run('TelLevel72: zone_enter L_Zone_Rift');
      await writeWalletFixture(file, id, 41);
      if (id === 'cog') {
        const { stat } = await import('node:fs/promises');
        session.savedWallet = {
          file,
          stamp: (await stat(file)).mtimeMs,
          open: farm.open,
          balances: { gloomsilver: 0, rivenstone: 0 },
          direct: { gloomsilver: 0, rivenstone: 0 },
        };
      }
      await checkSavedWallet(dir, session, mapFarm.credit);
      assert.equal(farm.coins[id], undefined, id);
      run(`COOP: my drop 8 ${id}:6 from the host`);
      run(`UXQ r60: Dragonling grabs ${id}:1 gold - pickup_gold`);
      await writeWalletFixture(file, id, 47);
      await checkSavedWallet(dir, session, mapFarm.credit);
      for (const target of [farm, hudFarm]) assert.equal(target.coins[id].gain, 6, id);
      run(`Pouch79: ${id} 41 -> 47 (+6)`);
      await writeWalletFixture(file, id, 67);
      await checkSavedWallet(dir, session, mapFarm.credit);
      for (const target of [farm, hudFarm]) assert.equal(target.coins[id].gain, 6, id);
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('HUD counts 20 of 29 offered Clockwork Cogs once across repeated wallet reads', async () => {
  const { checkSavedWallet } = await import('../personal/savedWallet.cjs');
  const dir = await mkdtemp(path.join(tmpdir(), 'oath-cog-'));
  try {
    const file = path.join(dir, 'stash.sav');
    const farm = mapFarm.newMap();
    const hudFarm = mapFarm.newMap();
    const session = { farm, hudFarm, stashFile: 'stash', mapOffset: 1, offset: 1, end: 100 };
    const run = (line) => {
      for (const target of [farm, hudFarm]) mapFarm.recordMap(target, line, () => 100);
    };
    run('TelLevel72: zone_enter L_Zone_Rift');
    await writeWalletFixture(file, 'cog', 27);
    await checkSavedWallet(dir, session, mapFarm.credit);
    for (const quantity of [1, 1, 1, 1, 1, 1, 1, 1, 3, 1, 6, 4, 5, 2]) {
      run(`COOP: my drop 8 cog:${quantity} from the host`);
    }
    for (const target of [farm, hudFarm]) assert.equal(target.coins.cog, undefined);
    await writeWalletFixture(file, 'cog', 47);
    await checkSavedWallet(dir, session, mapFarm.credit);
    run('Pouch79: cog 27 -> 47 (+20)');
    await checkSavedWallet(dir, session, mapFarm.credit);
    assert.deepEqual(
      farm.currencyEvents.filter((row) => row[3] !== 'offer'),
      [
        [100, 'cog', 20, 'save'],
        [100, 'cog', 20, 'already'],
      ],
    );
    for (const target of [farm, hudFarm]) {
      assert.equal(target.coins.cog.gain, 20);
      assert.equal(target.minutes[0].cog, 20);
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('HUD recognizes a first-pickup pulse for every wallet material', async () => {
  const { default: currencies } = await import('../personal/currencies.json', {
    with: { type: 'json' },
  });
  const farm = mapFarm.newMap();
  mapFarm.recordMap(farm, 'TelLevel72: zone_enter L_Zone_Rift', () => 1);
  for (const id of [...currencies, 'unknown_material']) {
    mapFarm.recordMap(farm, `PopMat32: first ${id} = Inventory glyph pulse, no toast`, () => 2);
    if (id === 'gold' || id === 'unknown_material')
      assert.equal(farm.pickupPulses?.[id], undefined);
    else assert.deepEqual(farm.pickupPulses[id], { at: 2, open: 1 }, id);
  }
  assert.deepEqual(farm.coins, {});
});

test('silver buys Rivenstone at the lowest seller ask, with no reverse-quote fallback', () => {
  assert.equal(rivenRate('gloomsilver', { rivenstone: { buy: 80, sell: 25, rate: 25 } }), 1 / 80);
  assert.equal(rivenRate('gloomsilver', { rivenstone: { buy: null, sell: 25, rate: 25 } }), null);
  assert.equal(rivenRate('rivenstone', {}), 1);
});

test('HUD preserves pickups across new logs until an explicit reset', async () => {
  const { hudFarms } = await import('../personal/income.mjs');
  const previous = { farm: { start: 10 }, hudFarm: { start: 30 } };
  const next = { farm: { start: 40 } };
  const empty = { farm: { coins: {} } };
  assert.deepEqual(hudFarms([{ farm: { start: 1 } }, previous, empty, next]), [
    previous.hudFarm,
    next.farm,
  ]);
  next.hudFarm = { start: 50 };
  assert.deepEqual(hudFarms([next, empty, previous]), [next.hudFarm]);
});

test('solo Rift rewards before telemetry count once and town wallet updates are excluded', () => {
  const farm = mapFarm.newMap();
  const run = (text) => mapFarm.recordMap(farm, text, () => 1000);
  run("Zone: SetZone 'Lantern Grove' (rift): 53 packs");
  run('CraftStep96: RL 150 gift gloomsilver x3 (have 5 -> 8)');
  run('TelLevel72: zone_enter L_Zone_Rift');
  run('Pouch79: gloomsilver 5 -> 8 (+3)');
  run('CraftStep96: RL 150 gift gloomsilver x3 (have 8 -> 9)');
  run("Zone: SetZone 'Town' (zone): 0 packs");
  run('UXQ r60: Dragonling grabs gloomsilver:1 gold - pickup_gold');
  assert.equal(farm.coins.gloomsilver.gain, 3);
});

test('HUD diagnostics retain reasons for silver and Rivenstone without inflating confirmed gains', () => {
  const farm = mapFarm.newMap();
  const run = (text) => mapFarm.recordMap(farm, text, () => 12345);
  run('Pouch79: gloomsilver 10 -> 12 (+2)');
  run('TelLevel72: zone_enter L_Zone_Rift');
  run('Pouch79: rivenstone 0 -> 1 (+1)');
  run('COOP: my drop 8 gloomsilver:1 from the host');
  run('UXQ r60: Dragonling grabs gloomsilver:1 gold - pickup_gold');
  run('Pouch79: gloomsilver 12 -> 13 (+1)');
  assert.deepEqual(
    farm.currencyEvents.map((row) => row[3]),
    ['outside', 'unmatched', 'offer', 'pickup', 'already'],
  );
  assert.equal(farm.coins.gloomsilver.gain, 1);
  assert.equal(farm.coins.rivenstone, undefined);
  for (let i = 0; i < 30; i++) run('Pouch79: rivenstone 0 -> 1 (+1)');
  assert.equal(farm.currencyEvents.length, 24);
});

test('gold wallet audits replace provisional pickups once, including bonuses and spending', () => {
  const f = mapFarm.newMap();
  let at = 60000;
  const run = (line) => mapFarm.recordMap(f, line, () => at);
  const audit = (earned, spent = 0, id = 'ABCD') =>
    run(
      `Wallet75: save Test (id ${id}) - wallet at bind 100, earned ${earned}, spent ${spent} -> want ${100 + earned - spent}, wallet ${100 + earned - spent}, hero ${100 + earned - spent} (AUDIT OK)`,
    );
  run('TelLevel72: zone_enter L_Zone_Rift');
  audit(0);
  run('UXQ r60: Dragonling grabs 90 gold - pickup_gold');
  audit(200, 20);
  audit(200, 20);
  at += 60000;
  run('UXQ r60: Dragonling grabs 100 gold - pickup_gold');
  audit(220, 20);
  assert.equal(f.coins.gold.gain, 220);
  assert.equal(f.minutes[2].gold, 20);
  assert.equal(f.goldComparison.pickups, 190);
  assert.equal(f.goldComparison.earned, 220);
  audit(5000, 0, 'FFFF');
  assert.equal(f.coins.gold.gain, 220);
  run('Telemetry: zone_exit Rift reason leave');
  audit(8000);
  run('TelLevel72: zone_enter L_Zone_Rift');
  audit(9000);
  assert.equal(f.coins.gold.gain, 220);
});

test('Rift HUD counts confirmed depth-cache and oath-card rewards once', () => {
  const f = mapFarm.newMap();
  const run = (line) => mapFarm.recordMap(f, line, () => 60000);
  const own = (text) => run('[2026.12.06-03.16.53:163][826]LogBrokenOath: Display: ' + text);
  run('TelLevel72: zone_enter L_Zone_Rift');
  own('Delve89: depth cache chest at (7905, 7699, 0) holds gloomsilver:3');
  own("Delve89: depth cache 3 Gloomsilver at depth 6 (tier 'The Deep Halls')");
  own("Delve89: depth cache 0 Gloomsilver at depth 6 (tier 'The Deep Halls')");
  own('Delve89: depth cache opened - gloomsilver:3');
  own('QhikPick113: picked card 1 of 3');
  own('QhikPick113: card 1 paid oath: oathsteel x5 + oathcinder');
  own('UXQ r60: Dragonling grabs oathsteel:1 gold - pickup_gold');
  // A solo wallet observation and a third-party chat line are not new loot.
  own('Pouch79: gloomsilver 10 -> 13 (+3)');
  run(
    'LogChat: Other player: LogBrokenOath: Display: Delve89: depth cache opened - gloomsilver:99',
  );
  assert.deepEqual(f.minutes[1], { gloomsilver: 3, oathsteel: 6, oathcinder: 1 });
  for (const [id, quantity] of Object.entries(f.minutes[1]))
    assert.equal(f.coins[id].gain, quantity);
});

test('Rift grants ignore unsupported rewards, invalid amounts and payouts outside the Rift', () => {
  const f = mapFarm.newMap();
  const run = (line) => mapFarm.recordMap(f, line, () => 1000);
  const own = (text) => run('[2026.12.06-03.16.53:163][826]LogBrokenOath: Display: ' + text);
  own('Delve89: depth cache opened - gloomsilver:3');
  run('TelLevel72: zone_enter L_Zone_Rift');
  own('QhikPick113: card 3 paid rune: logr reid isa');
  own('Delve89: depth cache opened - rune:3');
  own('Delve89: depth cache opened - gloomsilver:0');
  own('QhikPick113: card 1 paid oath: oathsteel x9007199254740992 + oathcinder');
  run("Zone: SetZone 'Town' (zone): 0 packs");
  own('QhikPick113: card 1 paid oath: oathsteel x5 + oathcinder');
  assert.deepEqual(f.coins, {});
  assert.deepEqual(f.minutes, {});
});

test('steel-only payouts and identical grants count as separate pickups; split solo pouch lines only observe', () => {
  const f = mapFarm.newMap();
  const run = (line, at = 60000) => mapFarm.recordMap(f, line, () => at);
  const own = (text, at) =>
    run('[2026.12.06-03.16.53:163][826]LogBrokenOath: Display: ' + text, at);
  run('TelLevel72: zone_enter L_Zone_Rift');
  own('QhikPick113: card 1 paid oath: oathsteel x4');
  own('Pouch79: oathsteel 2 -> 3 (+1)');
  own('Pouch79: oathsteel 3 -> 6 (+3)');
  own('QhikPick113: card 1 paid oath: oathsteel x4');
  own('QhikPick113: card 1 paid oath: oathsteel x5 + oathcinder', null);
  own('Delve89: depth cache opened - gloomsilver:3', 120000);
  assert.deepEqual(f.minutes, { 1: { oathsteel: 8 }, 2: { gloomsilver: 3 } });
});

test('partial CRLF Rift grant is counted when complete and not on restart or log rotation', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'oath-rift-grant-'));
  try {
    const f = path.join(dir, 'BrokenOath.log');
    const state = { sessions: {} };
    const prefix = '[2026.12.06-03.16.53:163][826]LogBrokenOath: Display: ';
    await writeFile(
      f,
      '\uFEFF' +
        'x'.repeat(512) +
        '\r\n' +
        prefix +
        'TelLevel72: zone_enter L_Zone_Rift\r\n' +
        prefix +
        'QhikPick113: card 1 paid oath: oathsteel x5',
    );
    await log.ingest(f, state);
    assert.equal(Object.values(state.sessions)[0].farm.coins.oathsteel, undefined);
    const restart = JSON.parse(JSON.stringify(state));
    await appendFile(f, ' + oathcinder\r\n');
    await log.ingest(f, restart);
    const backup = f + '.bak';
    await rename(f, backup);
    await log.ingest(backup, restart);
    const { coins } = Object.values(restart.sessions)[0].farm;
    assert.equal(coins.oathsteel.gain, 5);
    assert.equal(coins.oathcinder.gain, 1);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
