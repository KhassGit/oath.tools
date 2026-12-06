const { pinnaclePickup } = require('./pinnaclePickup.cjs');
const walletMaterials = new Set(require('./currencies.json').filter((id) => id !== 'gold'));

function trace(farm, at, coin, amount, reason, walletObservation = true) {
  if (
    !walletMaterials.has(coin) ||
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    !Number.isSafeInteger(at)
  )
    return;
  const wallet = ['confirmed', 'already', 'unmatched', 'mixed'].includes(reason) ? amount : 0;
  const hud = ['confirmed', 'save', 'gift', 'pickup'].includes(reason) ? amount : 0;
  if (wallet || hud) compareCurrency(farm, at, coin, wallet, hud, walletObservation);
  const rows = (farm.currencyEvents ||= []);
  rows.push([at, coin, amount, reason]);
  if (rows.length > 24) rows.shift();
}
function credit(farm, at, coin, amount) {
  (farm.coins[coin] ||= { gain: 0, spent: 0 }).gain += amount;
  const bucket = (farm.minutes[Math.floor(at / 60000)] ||= {});
  bucket[coin] = (bucket[coin] || 0) + amount;
  if (coin === 'gold' && farm.walletAudit) {
    const minute = Math.floor(at / 60000);
    const provisional = farm.walletAudit.minutes;
    provisional[minute] = (provisional[minute] || 0) + amount;
  }
}
// Replace provisional pickup totals only between verified saves of the same wallet in a Rift.
function reconcileGold(farm, line, at) {
  const match =
    /Wallet\d+: save .*? \(id ([a-f0-9]+)\) - wallet at bind (\d+), earned (\d+), spent (\d+) -> want (\d+), wallet (\d+), hero (\d+) \(AUDIT OK\)/i.exec(
      line,
    );
  const old = farm.walletAudit;
  delete farm.walletAudit;
  if (!match || at === null) return;
  const [bind, earned, spent, want, wallet, hero] = match.slice(2).map(Number);
  if (
    ![bind, earned, spent, want, wallet, hero].every(Number.isSafeInteger) ||
    bind + earned - spent !== want ||
    want !== wallet ||
    hero !== wallet
  )
    return;
  if (
    old &&
    old.id === match[1] &&
    old.bind === bind &&
    earned >= old.earned &&
    spent >= old.spent &&
    at >= old.at
  ) {
    const actual = earned - old.earned;
    const picked = Object.values(old.minutes).reduce((a, b) => a + b, 0);
    if (actual > picked) credit(farm, at, 'gold', actual - picked);
    else if (actual < picked) {
      let excess = picked - actual;
      farm.coins.gold.gain -= excess;
      for (const minute of Object.keys(old.minutes).reverse()) {
        const remove = Math.min(excess, old.minutes[minute]);
        farm.minutes[minute].gold -= remove;
        excess -= remove;
        if (!excess) break;
      }
    }
    const totals = (farm.goldComparison ||= { pickups: 0, earned: 0, intervals: 0 });
    totals.pickups += picked;
    totals.earned += actual;
    totals.intervals++;
    totals.at = at;
  }
  farm.walletAudit = { id: match[1], bind, earned, spent, at, minutes: {} };
}
function recordItem(farm, at, id, amount) {
  const minute = (farm.itemMinutes ||= {});
  const counts = (minute[Math.floor(at / 60000)] ||= {});
  counts[id] = (counts[id] || 0) + amount;
}
// The social capital also loads L_Zone_Rift. Its stage is built before zone_enter.
function capitalLocation(state, line) {
  if (
    /Display: Capital: (stage up|the wagon stands)|ToastLog: Warning No fighting in the Elven Capital/.test(
      line,
    )
  )
    state.inCapital = true;
  else if (
    state.inCapital &&
    /Display: Rift: entering |Zone: SetZone '.+' \(rift\):|TelLevel\d+: zone_enter (?!L_Zone_Rift\b)\w+/.test(
      line,
    )
  )
    delete state.inCapital;
  return state.inCapital;
}
// These lines confirm delivery to the local player. Spawn/count previews and
// card selections alone don't prove that a currency was awarded.
function riftGrant(line) {
  const local = /^\[[\d.:-]+\]\[\s*\d+\]LogBrokenOath: Display: (.+?)\s*$/.exec(line)?.[1];
  if (!local) return null;
  const cache = /^Delve\d+: depth cache opened - gloomsilver:(\d+)$/.exec(local);
  const card = /^QhikPick\d+: card \d+ paid oath: oathsteel x(\d+)( \+ oathcinder)?$/.exec(local);
  const amount = Number((cache || card)?.[1]);
  if (!Number.isSafeInteger(amount) || amount <= 0) return null;
  if (cache) return [['gloomsilver', amount]];
  return card[2]
    ? [
        ['oathsteel', amount],
        ['oathcinder', 1],
      ]
    : [['oathsteel', amount]];
}
function parseMap(farm, line, time) {
  const capital = capitalLocation(farm, line);
  const enter = /TelLevel\d+: zone_enter (\w+)/.exec(line);
  const zone = /Zone: SetZone '.+' \((rift|zone|town)\):/.exec(line);
  if (capital || enter || zone || line.includes('Telemetry: zone_exit Rift reason')) {
    const at = time(line);
    if (at === null) return;
    if (!capital && (enter?.[1] === 'L_Zone_Rift' || zone?.[1] === 'rift')) {
      farm.open ??= at;
      farm.start ??= at;
    } else if (farm.open != null) {
      farm.duration += Math.max(0, at - farm.open);
      farm.end = at;
      farm.open = null;
      delete farm.walletAudit;
      farm.recent = [];
      farm.coop = {};
    }
    return;
  }
  if (farm.open == null) {
    const wallet = /Pouch\d+: ([a-z0-9_]+) (\d+) -> (\d+) \(\+(\d+)\)/.exec(line);
    if (wallet && +wallet[3] - wallet[2] === +wallet[4])
      trace(farm, time(line), wallet[1], +wallet[4], 'outside');
    return;
  }
  const fragment = line.includes('Pinnacle') && pinnaclePickup(line);
  if (fragment) {
    const at = time(line);
    if (at !== null) recordItem(farm, at, fragment.id, fragment.amount);
    return;
  }
  const grant = riftGrant(line);
  if (grant) {
    const at = time(line);
    if (at !== null) {
      for (const [coin, amount] of grant) {
        credit(farm, at, coin, amount);
        trace(farm, at, coin, amount, 'gift');
      }
    }
    return;
  }
  const pulse = /PopMat\d+: first ([a-z0-9_]+) = Inventory glyph pulse, no toast/.exec(line);
  if (pulse && walletMaterials.has(pulse[1])) {
    const at = time(line);
    if (at !== null) (farm.pickupPulses ||= {})[pulse[1]] = { at, open: farm.open };
    return;
  }
  if (/Wallet\d+: save /.test(line)) {
    reconcileGold(farm, line, time(line));
    return;
  }
  const sigil = /Display: Sigil: \+(\d+) (Sigil .*?) \(([a-z0-9_.]+)\), pouch \d+/i.exec(line);
  const core = /Display: Core: \+(\d+) Core Sigil \(drop\)/.exec(line);
  if (sigil || core) {
    const at = time(line);
    if (at !== null)
      recordItem(farm, at, sigil ? sigil[2] : 'Core Sigil', Number((sigil || core)[1]));
    return;
  }
  // Equipment reveals and inventory tokens have no currency quantity or market quote.
  const item =
    /Reveal\d+: picked up ([a-z0-9_]+) Roll (\d+)%/.exec(line) ||
    /Dragonling grabs ([a-z][a-z0-9_.]+) gold - pickup_gold/.exec(line) ||
    /RedShards\d+: ([a-z0-9_]+) picked up, \d+ held/.exec(line);
  if (item) {
    const at = time(line);
    if (
      at !== null &&
      (item[2] !== undefined ||
        (item[1].startsWith('rune_') && line.includes('Dragonling grabs'))) &&
      !Object.hasOwn(Object.prototype, item[1])
    ) {
      recordItem(farm, at, item[1], 1);
    }
    if (at !== null)
      farm.lastItem = { id: item[1], at, roll: item[2] ?? null, shard: line.includes('RedShards') };
    return;
  }
  const gift = /CraftStep\d+: RL \d+ gift ([a-z0-9_]+) x(\d+) \(have (\d+) -> (\d+)\)/.exec(line);
  if (gift) {
    const [, coin, amount, before, after] = gift;
    const at = time(line);
    if (
      at !== null &&
      !Object.hasOwn(Object.prototype, coin) &&
      +after - +before === +amount &&
      +amount > 0
    ) {
      credit(farm, at, coin, +amount);
      trace(farm, at, coin, +amount, 'gift');
    }
    return;
  }
  const offer = /COOP: my drop (?:4 (\d+)|8 ([a-z0-9_]+):(\d+)) from the host/.exec(line);
  if (offer) {
    const coin = offer[2] || 'gold';
    if (Object.hasOwn(Object.prototype, coin)) return;
    const round = (farm.coop ||= {});
    const entry = (round[coin] ||= { offered: 0, picked: 0 });
    entry.picked = Math.min(entry.picked, entry.offered);
    entry.offered += Number(offer[1] || offer[3]);
    trace(farm, time(line), coin, Number(offer[1] || offer[3]), 'offer');
    return;
  }
  const wallet = /Pouch\d+: ([a-z0-9_]+) (\d+) -> (\d+) \(([+-]\d+)\)/.exec(line);
  if (wallet) {
    const [, coin, before, after, change] = wallet;
    const entry = farm.coop?.[coin];

    const delta = Number(change);
    const at = time(line);
    if (at === null || Number(after) - Number(before) !== delta || delta <= 0) return;
    if (!entry || !Object.hasOwn(farm.coop, coin)) {
      trace(farm, at, coin, delta, 'unmatched');
      return;
    }
    if (delta > entry.offered) {
      // A mixed wallet update cannot establish which offers were collected.
      trace(farm, at, coin, delta, 'mixed');
      delete farm.coop[coin];
      return;
    }
    const alreadyCounted = Math.min(delta, entry.picked);
    if (delta > alreadyCounted) credit(farm, at, coin, delta - alreadyCounted);
    if (delta > alreadyCounted) trace(farm, at, coin, delta - alreadyCounted, 'confirmed');
    if (alreadyCounted) trace(farm, at, coin, alreadyCounted, 'already', delta === alreadyCounted);
    entry.offered -= delta;
    entry.picked -= alreadyCounted;
    if (entry.offered === 0) delete farm.coop[coin];
    return;
  }
  if (!line.includes('pickup_gold')) return;
  const grab = /UXQ r\d+: Dragonling grabs (?:(\w+):)?(\d+) gold - pickup_gold/.exec(line);
  const walk = /UXQ r\d+: gold (\d+) walked over at .*pickup_gold/.exec(line);
  if (!grab && !walk) return;
  const at = time(line),
    coin = grab?.[1] || 'gold',
    amount = Number(grab?.[2] || walk[1]);
  if (at === null || !amount || ['__proto__', 'constructor', 'prototype'].includes(coin)) return;
  if (coin === 'gold') {
    farm.recent = (farm.recent || []).filter((p) => at - p.at < 3000);
    const other = farm.recent.findIndex((p) => p.amount === amount && p.pet !== Boolean(grab));
    if (other >= 0) {
      farm.recent.splice(other, 1);
      return;
    }
    farm.goldPicked = (farm.goldPicked || 0) + amount;
    farm.recent.push({ at, amount, pet: Boolean(grab) });
  }
  const entry = farm.coop?.[coin];
  if (entry) entry.picked = Math.min(entry.offered, entry.picked + amount);
  trace(farm, at, coin, amount, 'pickup');
  credit(farm, at, coin, amount);
}
// Keep whole-Rift counters independently of the rolling event preview.
function recordMap(farm, line, time) {
  if (line.includes('SoldName') && line.includes(': sale ')) {
    delete farm.pendingPayout;
    const sale = /SoldName\d+: sale ([a-f0-9-]{36}) named '(.+)' \(from listing\)/i.exec(line);
    farm.pendingSale = sale && { id: sale[1], name: sale[2], at: time(line) };
  } else if (farm.pendingSale && line.includes('ToastLog: Info ')) {
    const sale = farm.pendingSale;
    delete farm.pendingSale;
    const paid =
      /ToastLog: Info (.+), \+([\d,]+) (Gloomsilver|Rivenstone|Gold) is already in your gold \|/i.exec(
        line,
      );
    const at = time(line);
    const amount = paid && Number(paid[2].replaceAll(',', ''));
    if (
      paid &&
      paid[1] === sale.name &&
      at != null &&
      sale.at != null &&
      at >= sale.at &&
      at - sale.at <= 5000 &&
      Number.isSafeInteger(amount) &&
      amount > 0
    ) {
      farm.pendingPayout = { id: sale.id, coin: paid[3].toLowerCase(), amount, at };
    }
  }
  if (farm.pendingPayout) {
    const sale = farm.pendingPayout;
    const at = time(line);
    if (at !== null && (at < sale.at || at - sale.at > 1000)) delete farm.pendingPayout;
    else if (at !== null) {
      const claim = /Market: claimed 1 deliveries \(\+(\d+) gold\), 0 already paid/.exec(line);
      if (claim) sale.claimed = true;
      const pouch = /Pouch\d+: (rivenstone|gloomsilver) (\d+) -> (\d+) \(\+(\d+)\)/.exec(line);
      if (
        sale.claimed &&
        ((pouch &&
          pouch[1] === sale.coin &&
          +pouch[4] === sale.amount &&
          +pouch[3] - +pouch[2] === sale.amount) ||
          (claim && sale.coin === 'gold' && +claim[1] === sale.amount))
      ) {
        (farm.marketSales ||= {})[sale.id] ||= { coin: sale.coin, amount: sale.amount, at };
        delete farm.pendingPayout;
      }
    }
  }
  const before = farm.open;
  parseMap(farm, line, time);
  if (before == null && farm.open != null) {
    const runs = (farm.riftAudits ||= []);
    runs.push({ start: farm.open, end: 0, coins: {} });
    if (runs.length > 12) runs.shift();
  } else if (before != null && farm.open == null) {
    const run = farm.riftAudits?.at(-1);
    if (run && !run.end) run.end = farm.end;
  }
}
function compareCurrency(farm, at, coin, wallet, hud, walletObservation) {
  const run = farm.riftAudits?.at(-1);
  if (!run || run.end || farm.open !== run.start) return;
  const data = (run.coins[coin] ||= { wallet: 0, hud: 0, observations: 0, since: 0, first: 0 });
  data.wallet += wallet;
  data.hud += hud;
  if (wallet && walletObservation) data.observations++;
  if (data.wallet === data.hud) data.since = 0;
  else {
    data.since ||= at;
    data.first ||= at;
  }
}
function newMap() {
  return { coins: {}, minutes: {}, duration: 0 };
}
module.exports = { capitalLocation, recordMap, newMap, credit, trace, riftGrant };
