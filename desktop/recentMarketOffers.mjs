import { LISTING_LISTED_AT } from './listingAge.mjs';

export const MISSING_AT = 15;
const retentionMs = 30 * 60 * 1000;

export function previousOfferFromRow(row) {
  return {
    id: row[9]?.[0],
    title: row[9]?.[1],
    seller: row[5],
    prices: row[4],
    count: row[7],
    listedAt: row[LISTING_LISTED_AT],
    missingAt: row[MISSING_AT],
  };
}

// Offsets are required; never infer a posting date from a snapshot time.
function calendarInstant(value) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(
      value,
    )
  ) {
    return NaN;
  }
  const instant = Date.parse(value);
  if (!Number.isFinite(instant)) return NaN;
  const day = value.slice(0, 10);
  return new Date(day + 'T00:00:00Z').toISOString().slice(0, 10) === day ? instant : NaN;
}

function subMillisecond(value) {
  return (value.match(/\.(\d+)(?:Z|[+-]\d{2}:\d{2})$/)?.[1] || '').padEnd(6, '0').slice(3, 6);
}

function previousListedAt(offer) {
  const instant = calendarInstant(offer.listedAt);
  const missing = calendarInstant(offer.missingAt);
  if (!Number.isFinite(instant) || !Number.isFinite(missing) || instant > missing) return null;
  if (instant === missing && subMillisecond(offer.listedAt) > subMillisecond(offer.missingAt))
    return null;
  return offer.listedAt;
}

export function recentMarketOffers(offers, now) {
  return offers
    .filter((offer) => {
      const elapsed = now - Date.parse(offer.missingAt);
      return offer.id && Number.isFinite(elapsed) && elapsed >= 0 && elapsed < retentionMs;
    })
    .sort((a, b) => Date.parse(b.missingAt) - Date.parse(a.missingAt))
    .map((offer) => ({ ...offer, listedAt: previousListedAt(offer) }));
}
