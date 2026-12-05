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
    row.rate = native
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

export function visitEstimate(r, quotes, date, now = Date.now()) {
  // A Rift exit stores the game's displayed clock in "at"; only reportAt
  // has evidence for a UTC instant. Never compare wall time with a league boundary.
  const withinLeague =
    !quotes?.leagueStart ||
    (Number.isSafeInteger(r.reportAt) &&
      r.reportAt > 0 &&
      r.reportAt <= now + 300000 &&
      r.reportAt >= Date.parse(quotes.leagueStart));
  const fresh = (quotes?.manual || quoteIsFresh(date, now)) && withinLeague;
  const lines = [];
  let value = 0,
    priced = 0,
    unknown = 0;
  for (const [kind, amounts] of [
    ['coins', r.pickups?.coins],
    ['items', r.pickups?.valuedItems],
  ]) {
    for (const [id, n] of Object.entries(amounts || {})) {
      const quote = quotes?.[kind]?.[id];
      const rate =
        kind === 'coins' && id === 'rivenstone' ? 1 : fresh || quote?.manual ? quote?.rate : null;
      const quantity = kind === 'coins' ? n?.gain : n;
      if (!Number.isFinite(quantity) || quantity <= 0) continue;
      const hasRate = Number.isFinite(rate) && rate > 0;
      lines.push({ kind, id, quantity, value: hasRate ? rate * quantity : null });
      if (hasRate) {
        priced++;
        value += rate * quantity;
      } else unknown++;
    }
  }
  return { value: priced ? value : null, unknown, lines };
}
