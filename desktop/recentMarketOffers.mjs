export const MISSING_AT = 15;
const retentionMs = 30 * 60 * 1000;

export function previousOfferFromRow(row) {
  return {
    id: row[9]?.[0],
    title: row[9]?.[1],
    seller: row[5],
    prices: row[4],
    count: row[7],
    missingAt: row[MISSING_AT],
  };
}

export function recentMarketOffers(offers, now) {
  return offers
    .filter((offer) => {
      const elapsed = now - Date.parse(offer.missingAt);
      return offer.id && Number.isFinite(elapsed) && elapsed >= 0 && elapsed < retentionMs;
    })
    .sort((a, b) => Date.parse(b.missingAt) - Date.parse(a.missingAt));
}
