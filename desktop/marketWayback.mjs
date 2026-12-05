const root = 'https://raw.githubusercontent.com/KhassGit/oath.tools/market-history/';
const token = /^[a-z0-9_][a-z0-9_.-]{0,119}$/i;
const leagueId = /^[a-z0-9]+-(sc|hc)-trade$/;
const key = /^\d{8}T\d{12}Z$/;
const date = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{6})?\+00:00$/;
const utc = (s) => typeof s === 'string' && date.test(s) && Number.isFinite(Date.parse(s));
const positive = (n, min = 0) => Number.isSafeInteger(n) && n >= min;
const bad = () => {
  throw new Error('Invalid Market archive response');
};
const match = (pattern, value) => typeof value === 'string' && pattern.test(value);
const object = (o) => o && typeof o === 'object' && !Array.isArray(o);

// Archive labels must identify the same date and time in every time zone.
export function formatMarketWaybackTime(value) {
  return utc(value) ? value.slice(0, 19).replace('T', ' ') + ' UTC' : '—';
}

function scope(doc, league) {
  if (!object(doc) || doc.schema !== 1 || doc.league !== league || !leagueId.test(league)) bad();
}
function snapshot(s) {
  if (
    !object(s) ||
    !match(key, s.key) ||
    !utc(s.time) ||
    typeof s.capped !== 'boolean' ||
    !positive(s.count) ||
    s.count > 10_000 ||
    !positive(s.omitted)
  )
    bad();
  return { key: s.key, time: s.time, capped: s.capped, count: s.count, omitted: s.omitted };
}
export function parseMarketWaybackIndex(doc, league) {
  scope(doc, league);
  if (!Array.isArray(doc.snapshots) || doc.snapshots.length > 78) bad();
  const snapshots = doc.snapshots.map(snapshot);
  const hours = new Set(snapshots.map((s) => s.time.slice(0, 13)));
  if (
    hours.size !== snapshots.length ||
    new Set(snapshots.map((s) => s.key)).size !== snapshots.length ||
    snapshots.some((s, i) => i > 0 && s.time >= snapshots[i - 1].time)
  )
    bad();
  return snapshots;
}
function row(values) {
  if (!Array.isArray(values) || values.length !== 8) bad();
  const [base, unique, rarity, slot, count, level, listedAt, prices] = values;
  if (
    !match(token, base) ||
    (unique !== '' && !match(token, unique)) ||
    !match(token, rarity) ||
    (slot !== '' && !match(token, slot)) ||
    !positive(count, 1) ||
    (level !== null && !positive(level)) ||
    (listedAt !== null && !utc(listedAt)) ||
    !object(prices) ||
    !Object.keys(prices).length ||
    !Object.entries(prices).every(([coin, amount]) => match(token, coin) && positive(amount, 1))
  )
    bad();
  return [base, unique, rarity, slot, count, level, listedAt, prices];
}
export function parseMarketWaybackSnapshot(doc, league, entry) {
  scope(doc, league);
  const info = snapshot(doc);
  if (
    Object.entries(info).some(([k, v]) => entry[k] !== v) ||
    !Array.isArray(doc.rows) ||
    doc.rows.length !== info.count
  )
    bad();
  return { ...info, rows: doc.rows.map(row) };
}
async function read(league, file, max, fetcher) {
  if (!leagueId.test(league)) bad();
  const prefix = league === 'bt1-sc-trade' ? '' : 'leagues/' + league + '/';
  const response = await fetcher(root + prefix + 'wayback-v1/' + file, {
    cache: 'no-cache',
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
  });
  if (response.status === 404) return null;
  if (!response.ok || !response.body) bad();
  const reader = response.body.getReader(),
    decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0,
    json = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) bad();
      json += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
  return JSON.parse(json + decoder.decode());
}
export async function fetchMarketWaybackIndex(league, fetcher = fetch) {
  const doc = await read(league, 'index.json', 16384, fetcher);
  return doc ? parseMarketWaybackIndex(doc, league) : [];
}
export async function fetchMarketWaybackSnapshot(league, entry, fetcher = fetch) {
  const info = snapshot(entry);
  const doc = await read(league, info.key + '.json', 2097152, fetcher);
  return doc ? parseMarketWaybackSnapshot(doc, league, info) : null;
}
