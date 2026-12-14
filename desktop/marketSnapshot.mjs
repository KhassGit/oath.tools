export function marketObservationTime(time, now = Date.now()) {
  const instant = typeof time === 'string' ? Date.parse(time) : NaN;
  return instant <= now ? instant : NaN;
}

export function marketCoverage(capped) {
  return typeof capped === 'boolean' ? capped : null;
}

function sourceTime(row) {
  return row?.sourceTime ?? row?.time;
}

export function compareMarketTimes(a, b) {
  const ms = Date.parse(a) - Date.parse(b);
  if (ms !== 0) return ms;
  // The official generation can include microseconds. Offset/UTC spellings
  // are equivalent but two distinct generations inside one millisecond are not.
  const fraction = (value) =>
    /\.(\d+)(?:Z|[+-]\d{2}:?\d{2})$/i.exec(value)?.[1]?.replace(/0+$/, '') || '';
  const left = fraction(a);
  const right = fraction(b);
  return left > right ? 1 : left < right ? -1 : 0;
}

export function preferMarketObservation(current, saved) {
  if (!current) return false;
  if (!saved) return true;
  const order = compareMarketTimes(sourceTime(current), sourceTime(saved));
  return order > 0 || (order === 0 && (saved.capped !== false || current.capped === false));
}

function snapshot(time, rows, capped, source, now, uniqueVariantRows) {
  return Number.isFinite(marketObservationTime(time, now)) && Array.isArray(rows)
    ? {
        time,
        rows,
        capped: marketCoverage(capped),
        source,
        ...(Array.isArray(uniqueVariantRows) ? { uniqueVariantRows } : {}),
      }
    : null;
}

export function selectMarketSnapshot(catalog, saved, leagueId, now = Date.now()) {
  // Scanner state can contain an empty startup message, a foreign cache or
  // a manual exchange-rate timestamp. None is a live offers snapshot.
  // The renderer only passes history loaded for this market league.
  const stored = leagueId
    ? snapshot(saved?.time, saved?.rows, saved?.capped, 'archive', now, saved?.uniqueVariantRows)
    : null;
  const source = catalog?.lootQuotes;
  if (leagueId && source?.league === leagueId && !source.offline) {
    const origin = catalog.snapshotOrigin === 'cached' ? 'scanner-cache' : 'scanner';
    const current = snapshot(
      catalog.date,
      catalog.marketRows,
      catalog.capped,
      origin,
      now,
      catalog.uniqueVariantRows,
    );
    if (preferMarketObservation(current, stored)) return current;
  }
  return stored;
}

export function marketItemQuote(snapshot, identity) {
  if (!snapshot || !identity) return null;
  const [base, unique, rarity, , currency] = identity;
  // Do not mix medians for different rarities or currencies.
  const row = snapshot.rows.find(
    (row) => row[0] === base && row[1] === unique && row[2] === rarity && row[4] === currency,
  );
  return {
    time: snapshot.time,
    source: snapshot.source,
    capped: snapshot.capped,
    median: Number.isFinite(row?.[5]) ? row[5] : null,
    minimum: Number.isFinite(row?.[6]) ? row[6] : null,
  };
}

// The scanner aggregates prices the same way as the archive. Its in-memory
// observation can be fresher than the hourly archive; never persist it here.
export function historyWithLiveMarket(history, catalog, league, now) {
  const unchanged = { history, live: null };
  if (
    !league ||
    catalog?.snapshotOrigin !== 'live' ||
    catalog.lootQuotes?.league !== league ||
    catalog.lootQuotes.offline ||
    !Array.isArray(catalog.marketRows)
  )
    return unchanged;
  const at = marketObservationTime(catalog.date, now);
  if (!Number.isFinite(at)) return unchanged;
  const time = new Date(at).toISOString();
  const live = {
    time,
    sourceTime: catalog.date,
    rows: catalog.marketRows,
    ...(Array.isArray(catalog.uniqueVariantRows)
      ? { uniqueVariantRows: catalog.uniqueVariantRows }
      : {}),
    unusable: [],
    capped: catalog.capped,
    live: true,
  };
  const replaced = [];
  for (const [key, row] of Object.entries(history)) {
    const savedTime = sourceTime(row) ?? key;
    if (!Number.isFinite(marketObservationTime(savedTime, now))) continue;
    const order = compareMarketTimes(live.sourceTime, savedTime);
    if (order < 0) return unchanged;
    if (order === 0) {
      if (
        Array.isArray(row?.rows) &&
        !preferMarketObservation(live, { ...row, sourceTime: savedTime })
      )
        return unchanged;
      replaced.push(key);
    }
  }
  const selectedHistory = { ...history };
  for (const key of replaced) delete selectedHistory[key];
  selectedHistory[time] = live;
  return { history: selectedHistory, live };
}
