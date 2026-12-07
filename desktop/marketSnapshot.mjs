export function marketObservationTime(time, now = Date.now()) {
  const instant = typeof time === 'string' ? Date.parse(time) : NaN;
  return instant <= now ? instant : NaN;
}

function snapshot(time, rows, capped, source, now, uniqueVariantRows) {
  return Number.isFinite(marketObservationTime(time, now)) && Array.isArray(rows)
    ? {
        time,
        rows,
        capped: Boolean(capped),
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
    if (current && (!stored || Date.parse(current.time) >= Date.parse(stored.time))) return current;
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
  if (
    !Number.isFinite(at) ||
    Object.keys(history).some((time) => marketObservationTime(time, now) > at)
  )
    return unchanged;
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
  return { history: { ...history, [time]: live }, live };
}
