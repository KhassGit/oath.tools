import { isPinnacleFragment } from './pinnacleFragments.mjs';
import { gameLogMinute } from './income.mjs';

export function quoteIsFresh(timestamp, now = Date.now()) {
  const snapshot = Date.parse(timestamp);
  return snapshot <= now && now - snapshot <= 6 * 3600000;
}
export function lootEstimate(
  sessions,
  quotes,
  timestamp,
  now = Date.now(),
  supported = () => true,
) {
  const fresh = quotes?.manual || quoteIsFresh(timestamp, now);
  const minute = Math.floor(now / 60000);
  const recent = new Set(Array.from({ length: 60 }, (_, i) => gameLogMinute(minute - i)));
  const rows = new Map();
  function add(kind, id, total, hour) {
    total = Number.isFinite(total) && total > 0 ? total : 0;
    hour = Number.isFinite(hour) && hour > 0 ? hour : 0;
    if (!total && !hour) return;
    const key = kind + ':' + id;
    const row = rows.get(key) || { kind, id, total: 0, hour: 0 };
    row.total += total;
    row.hour += hour;
    rows.set(key, row);
  }
  for (const session of sessions ?? []) {
    for (const [id, coin] of Object.entries(session.coins || {})) add('coin', id, coin?.gain, 0);
    for (const [key, counts] of Object.entries(session.minutes || {})) {
      if (recent.has(+key))
        for (const [id, count] of Object.entries(counts ?? {})) add('coin', id, 0, count);
    }
    for (const [key, counts] of Object.entries(session.itemMinutes || {})) {
      for (const [id, count] of Object.entries(counts ?? {}))
        if (supported(id)) add('item', id, count, recent.has(+key) ? count : 0);
    }
  }
  let hour = 0,
    total = 0,
    unknown = 0,
    priced = 0,
    converted = false;
  for (const row of rows.values()) {
    row.quote = (row.kind === 'coin' ? quotes?.coins : quotes?.items)?.[row.id];
    const native = row.kind === 'coin' && row.id === 'rivenstone';
    row.rate = isPinnacleFragment(row.id)
      ? null
      : native
        ? 1
        : (fresh || row.quote?.manual) && row.quote?.rate > 0
          ? row.quote.rate
          : null;
    if (row.rate === null) {
      if (row.hour) unknown++;
      continue;
    }
    total += row.total * row.rate;
    hour += row.hour * row.rate;
    if (row.hour) {
      priced++;
      if (!native) converted = true;
    }
  }
  return {
    rows: [...rows.values()]
      .filter((r) => r.total > 0)
      .sort((a, b) => b.hour * (b.rate || 0) - a.hour * (a.rate || 0) || b.hour - a.hour),
    hour: unknown && !priced ? null : hour,
    total,
    unknown,
    converted,
    fresh,
  };
}

// These Rift materials can be awarded directly even when the exchange has no price.
// Use the same verified last-hour quantities as the breakdown, never wallet deltas.
export function compactRiftMaterialRates(rows, pinned = []) {
  const materials = ['oathsteel', 'oathcinder'];
  return materials.flatMap((id) => {
    if (pinned.includes(id)) return [];
    const row = rows.find((r) => r.kind === 'coin' && r.id === id);
    return row?.hour > 0 ? [{ id, quantity: row.hour }] : [];
  });
}

function historicalRate(kind, id, row, quotes, fresh, now) {
  if (isPinnacleFragment(id)) return null;
  if (kind === 'coins' && id === 'rivenstone') return 1;
  const quote = quotes?.[kind]?.[id];
  const withinLeague =
    !quotes?.leagueStart ||
    (Number.isSafeInteger(row.reportAt) &&
      row.reportAt > 0 &&
      row.reportAt <= now + 300000 &&
      row.reportAt >= Date.parse(quotes.leagueStart));
  if (!quote?.manual && !(withinLeague && fresh)) return null;
  return Number.isFinite(quote?.rate) && quote.rate > 0 ? quote.rate : null;
}

export function aggregateItemPickups(events, quotes, date, now = Date.now()) {
  const rows = new Map();
  const fresh = quotes?.manual || quoteIsFresh(date, now);
  for (const event of events) {
    if (event.type !== 'item' || !Number.isFinite(event.n) || event.n <= 0) continue;
    const row = rows.get(event.id) || { quantity: 0, priced: 0, rate: null, value: null };
    row.quantity += event.n;
    const rate = historicalRate('items', event.id, event, quotes, fresh, now);
    if (rate !== null) {
      row.rate = rate;
      row.priced += event.n;
      row.value = (row.value ?? 0) + rate * event.n;
    }
    rows.set(event.id, row);
  }
  return [...rows];
}

export function visitEstimate(r, quotes, date, now = Date.now()) {
  // A Rift exit stores the game's displayed clock in "at"; only reportAt
  // has evidence for a UTC instant shared with the aggregate pickup report.
  const fresh = quotes?.manual || quoteIsFresh(date, now);
  const lines = [];
  let value = 0,
    priced = 0,
    unknown = 0;
  for (const [kind, amounts] of [
    ['coins', r.pickups?.coins],
    ['items', r.pickups?.valuedItems],
  ]) {
    for (const [id, n] of Object.entries(amounts || {})) {
      const rate = historicalRate(kind, id, r, quotes, fresh, now);
      const quantity = kind === 'coins' ? n?.gain : n;
      if (!Number.isFinite(quantity) || quantity <= 0) continue;
      const hasRate = rate !== null;
      lines.push({ kind, id, quantity, value: hasRate ? rate * quantity : null });
      if (hasRate) {
        priced++;
        value += rate * quantity;
      } else unknown++;
    }
  }
  return { value: priced ? value : null, unknown, lines };
}

// Pouch snapshots may arrive when inventory opens, not when the loot was picked up.
// Show the newest unmatched evidence per material without counting it as another drop.
export function unassignedWalletObservations(sessions, now = Date.now()) {
  const end = Math.floor(now / 60000);
  const recent = new Set(Array.from({ length: 60 }, (_, i) => gameLogMinute(end - i)));
  const rows = new Map();
  for (const session of sessions || []) {
    for (const [at, id, amount, reason] of session.currencyEvents || []) {
      if (!Number.isSafeInteger(at) || !recent.has(Math.floor(at / 60000))) continue;
      if (!Number.isSafeInteger(amount) || amount <= 0 || !['unmatched', 'mixed'].includes(reason))
        continue;
      if ((rows.get(id)?.at ?? -Infinity) < at) rows.set(id, { at, id, amount });
    }
  }
  return [...rows.values()].sort((a, b) => b.at - a.at || a.id.localeCompare(b.id));
}
