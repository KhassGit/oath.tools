function snapshot(time, rows, capped, source) {
  return typeof time === 'string' && Number.isFinite(Date.parse(time)) && Array.isArray(rows)
    ? { time, rows, capped: Boolean(capped), source }
    : null;
}

export function selectMarketSnapshot(catalog, saved, leagueId) {
  // Scanner state can contain an empty startup message, a foreign cache or
  // a manual exchange-rate timestamp. None is a live offers snapshot.
  // The renderer only passes history loaded for this market league.
  const stored = leagueId ? snapshot(saved?.time, saved?.rows, saved?.capped, 'archive') : null;
  const source = catalog?.lootQuotes;
  if (leagueId && source?.league === leagueId && !source.offline) {
    const origin = catalog.snapshotOrigin === 'cached' ? 'scanner-cache' : 'scanner';
    const current = snapshot(catalog.date, catalog.marketRows, catalog.capped, origin);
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
