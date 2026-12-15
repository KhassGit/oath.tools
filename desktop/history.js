import { compareMarketTimes, preferMarketObservation } from './marketSnapshot.mjs';

const feeds = new Map();
const root = 'https://raw.githubusercontent.com/KhassGit/oath.tools/market-history/';
async function read(name) {
  const response = await fetch(root + name, {
    cache: 'no-cache',
    signal: AbortSignal.timeout(20000),
  });
  if (response.status === 404) return {};
  if (!response.ok) throw Error(response.status);
  return response.json();
}
export function historyPeriod(sortedDates, days, now, archived) {
  const end = archived ? Date.parse(sortedDates.at(-1)) : now;
  return sortedDates.filter((date) => {
    const age = end - Date.parse(date);
    return age >= 0 && age < days * 86400000;
  });
}
export function medianChange(points, median, quoteTime, periodEnd, days) {
  if (!Number.isFinite(median) || !Number.isFinite(quoteTime) || !Number.isFinite(periodEnd))
    return null;
  const start = periodEnd - days * 86400000;
  if (quoteTime <= start || quoteTime > periodEnd) return null;
  const baseline = points?.find(([day, value]) => {
    const time = Math.round(day * 86400000);
    return time > start && time < quoteTime && Number.isFinite(value);
  });
  return baseline && baseline[1] > 0 ? 100 * (median / baseline[1] - 1) : null;
}
const newest = (records) =>
  Object.keys(records ?? {})
    .sort()
    .at(-1);
function mergeSnapshots(target, source) {
  for (const [key, point] of Object.entries(source ?? {})) {
    if (preferMarketObservation(point, target[key])) target[key] = point;
  }
  return target;
}
export function marketArchiveState(last, now, archived) {
  if (!last || !Number.isFinite(Date.parse(last))) return 'unavailable';
  if (!archived && now - Date.parse(last) >= 2 * 3600000) return 'delayed';
  return 'available';
}
function parseSnapshots(body) {
  const snapshots = {};
  for (const day of Object.values(body ?? {})) {
    if (!day?.directQuotes || !Array.isArray(day.rows)) continue;
    const time = new Date(day.time ?? NaN);
    if (!Number.isFinite(time.getTime())) continue;
    const date = time.toISOString();
    const rows = [],
      unusable = [];
    for (const row of day.rows) {
      if (!Array.isArray(row) || typeof row[0] !== 'string' || typeof row[4] !== 'string') continue;
      if (Number.isFinite(row[5]) || Number.isFinite(row[6])) rows.push(row);
      else unusable.push(row);
    }
    const sourceTime = typeof day.time === 'string' ? day.time : date;
    const point = { ...day, sourceTime, time: date, rows, unusable };
    if (preferMarketObservation(point, snapshots[date])) snapshots[date] = point;
  }
  return snapshots;
}
export function loadHistory() {
  const { marketLeague: league } = window.oath.leagueState();
  if (!league || !/^[a-z0-9]+-(sc|hc)-trade$/.test(league.id)) return Promise.resolve({});
  const prefix = league.id === 'bt1-sc-trade' ? '' : 'leagues/' + league.id + '/';
  const cached = feeds.get(prefix);
  if (cached?.request && Date.now() < cached.expires) return cached.request;
  const entry = { sources: cached?.sources ?? [], expires: Date.now() + 300000 };
  entry.request = Promise.allSettled([
    read(prefix + 'history.json'),
    read(prefix + 'recent-hours.json'),
  ])
    .then((results) => {
      entry.sources = results.map((result, index) => {
        const previous = entry.sources[index];
        if (result.status === 'rejected') return previous;
        const fresh = parseSnapshots(result.value);
        const previousTime = previous?.[newest(previous)]?.sourceTime;
        const freshTime = fresh[newest(fresh)]?.sourceTime;
        // A failed or regressing endpoint must not erase the last good data.
        if (previousTime && (!freshTime || compareMarketTimes(freshTime, previousTime) < 0))
          return previous;
        // A successful refresh controls which keys stay. Keep better observations
        // only at keys still present, not the entire older cache.
        for (const [key, point] of Object.entries(fresh)) {
          if (!preferMarketObservation(point, previous?.[key])) fresh[key] = previous[key];
        }
        return fresh;
      });
      const snapshots = entry.sources.reduce(mergeSnapshots, {});
      const failure = results.find((result) => result.status === 'rejected');
      if (failure && !Object.keys(snapshots).length) throw failure.reason;
      return snapshots;
    })
    .catch((error) => {
      if (feeds.get(prefix) === entry) feeds.delete(prefix);
      throw error;
    });
  feeds.set(prefix, entry);
  return entry.request;
}
