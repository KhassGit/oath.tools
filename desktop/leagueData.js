export const selectedLeague = window.oath.leagueState().current;
const pending = new Map();
export function leagueFile(url, ttl, signal) {
  const now = Date.now();
  for (const [key, entry] of pending) if (entry.until <= now) pending.delete(key);
  const cached = pending.get(url);
  if (cached && (!signal || cached.settled)) return cached.request;
  const entry = { request: null, until: now + ttl, settled: false };
  entry.request = fetch(url, { signal: signal ?? AbortSignal.timeout(20000) })
    .then((response) => {
      if (!response.ok) throw Error(String(response.status));
      return response.json();
    })
    .then((result) => {
      entry.settled = true;
      // A caller-owned timeout must not cancel an explicit or shared read.
      if (signal && !signal.aborted && !pending.has(url)) pending.set(url, entry);
      return result;
    })
    .catch((error) => {
      if (pending.get(url) === entry) pending.delete(url);
      throw error;
    });
  if (!signal) pending.set(url, entry);
  return entry.request;
}
export const leagueMeta = () =>
  selectedLeague.private
    ? Promise.resolve(null)
    : leagueFile('https://api.playbrokenoath.com/v1/meta/' + selectedLeague.id + '.json', 3600000);
export function leagueIndex(league = selectedLeague) {
  if (league.private) return Promise.resolve(null);
  const file =
    league.id === 'bt1-sc-trade'
      ? 'ladder.json'
      : 'ladders/' + encodeURIComponent(league.id) + '/ladder.json';
  return leagueFile(
    'https://raw.githubusercontent.com/KhassGit/oath.tools/market-history/' +
      file +
      '?window=' +
      Math.floor(Date.now() / 300000),
    300000,
  );
}
