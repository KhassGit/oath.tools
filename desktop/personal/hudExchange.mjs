import { quoteIsFresh } from './lootEstimate.mjs';

export function hudExchange(book, quotes, timestamp, now = Date.now()) {
  const offered = book?.rivenstone?.buy;
  const rate = Number.isFinite(offered) && offered > 0 ? offered : null;
  if (rate !== null && quotes?.coins?.gloomsilver?.manual === true)
    return { status: 'manual', rate, timestamp: null };
  const at = typeof timestamp === 'string' ? Date.parse(timestamp) : NaN;
  if (!quotes?.league || quotes.offline || !Number.isFinite(at) || at > now)
    return { status: 'unavailable', rate: null, timestamp: null };
  if (quotes.snapshotOrigin !== 'live' || !quoteIsFresh(timestamp, now))
    return { status: rate === null ? 'unavailable' : 'saved', rate, timestamp };
  if (rate !== null) return { status: 'live', rate, timestamp };
  const status =
    quotes.capped === true ? 'sample' : quotes.capped === false ? 'empty' : 'unavailable';
  return { status, rate, timestamp };
}
