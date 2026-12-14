import { computed, ref, watch } from 'vue';
import { compareMarketTimes, marketCoverage, preferMarketObservation } from '../marketSnapshot.mjs';

const positive = (n) => Number.isFinite(n) && n > 0;
const newestSnapshot = (snapshots) =>
  Object.values(snapshots || {}).sort((a, b) => Date.parse(b.time) - Date.parse(a.time))[0];
const rate = (book, coin) => {
  const quote = book?.[coin];
  const value = typeof quote === 'number' ? quote : quote?.rate;
  return positive(value) ? value : undefined;
};
export function gearKey([base, uid, rarity, forge]) {
  const key = [base.toLowerCase(), (uid || '').toLowerCase(), rarity];
  if (key[1] && rarity === 'Unique' && (forge === 0 || forge === 2)) key.push(forge);
  return JSON.stringify(key);
}

export const itemGearKey = ({ base, unique, rarity, forged }) =>
  gearKey([base, unique, rarity, forged]);

export function datedUniqueQuote(history, item, now = Date.now()) {
  if (!item?.unique || item.rarity !== 'Unique' || ![0, 2].includes(item.forged)) return;
  const cutoff = new Date(now);
  cutoff.setUTCHours(0, 0, 0, 0);
  cutoff.setUTCDate(cutoff.getUTCDate() - 29);
  const base = item.base.toLowerCase(),
    uid = item.unique.toLowerCase();
  for (const day of Object.keys(history || {})
    .sort()
    .reverse()) {
    const time = Date.parse(day);
    const rows = history[day]?.uniqueVariantRows;
    if (!Number.isFinite(time) || time < cutoff.getTime() || time > now || !Array.isArray(rows))
      continue;
    const row = rows.find(
      ([b, u, forge, coin, median]) =>
        b === base &&
        u === uid &&
        forge === item.forged &&
        coin === 'gloomsilver' &&
        positive(median),
    );
    if (row) return { approx: row[4], approxN: row[6], historyDay: day };
  }
}

// Use one observation (and its rates) for the entire table, including duplicate items.
export function gearMedians(history, book) {
  const snapshot = newestSnapshot(history);
  const ownBook = snapshot?.exchange ?? book;
  const prices = new Map();
  function setPrice(key, coin, median, count, unknownVariant = false) {
    const silver = coin === 'gloomsilver' ? 1 : rate(ownBook, coin);
    const value = coin === 'rivenstone' ? median : (median * silver) / rate(ownBook, 'rivenstone');
    if (!positive(value) || !positive(count)) return;
    if (!prices.has(key) || prices.get(key).count < count)
      prices.set(key, { value, count, unknownVariant });
  }
  for (const [base, uid, rarity, , coin, median, , count] of snapshot?.rows || []) {
    setPrice(gearKey([base, uid, rarity]), coin, median, count, rarity === 'Unique');
  }
  const variantRows = snapshot?.uniqueVariantRows;
  for (const [base, uid, forge, coin, median, , count] of Array.isArray(variantRows)
    ? variantRows
    : []) {
    if (uid && (forge === 0 || forge === 2))
      setPrice(gearKey([base, uid, 'Unique', forge]), coin, median, count);
  }
  return prices;
}

export function selectGearMarket(quote, history, book, now) {
  const saved = newestSnapshot(
    Object.fromEntries(
      Object.entries(history || {}).filter(([, row]) => Date.parse(row.time) <= now),
    ),
  );
  const current =
    quote && quote.source !== 'archive' && Date.parse(quote.time) <= now
      ? {
          ...quote,
          exchange: book,
        }
      : null;
  if (
    current &&
    !rate(current.exchange, 'rivenstone') &&
    compareMarketTimes(current.time, saved?.time) === 0 &&
    rate(saved.exchange, 'rivenstone')
  ) {
    current.exchange = saved.exchange;
  }
  if (
    current?.rows.length &&
    !current.uniqueVariantRows &&
    compareMarketTimes(current.time, saved?.time) === 0
  )
    current.uniqueVariantRows = saved.uniqueVariantRows;
  // Prefer the newest eligible observation, except when the scanner cannot convert
  // prices and an official saved observation in this league can.
  const source =
    preferMarketObservation(current, saved) &&
    (!current.rows.length ||
      rate(current.exchange, 'rivenstone') ||
      !rate(saved?.exchange, 'rivenstone'))
      ? current
      : saved && { ...saved, source: 'archive' };
  return source
    ? {
        time: source.time,
        saved: source.source !== 'scanner',
        capped: marketCoverage(source.capped),
        delayed: now - Date.parse(source.time) >= 2 * 3600000,
        prices: gearMedians({ source }, {}),
      }
    : null;
}

const liveGearKey = (row) => JSON.stringify([row.build, row.updated_at]);

export function useLadderValues(heroes, requested, market, loadBuild, liveGeneration) {
  const cache = ref({ generation: null, keys: new Map() });
  const prices = computed(() => market()?.prices);
  watch(
    [requested, liveGeneration],
    async ([rows, generation], _, onCleanup) => {
      let cancelled = false;
      onCleanup(() => {
        cancelled = true;
      });
      if (cache.value.generation !== generation) cache.value = { generation, keys: new Map() };
      if (!generation) return;
      const keys = cache.value.keys;
      const pending = rows.filter(
        (row) =>
          row.has_build &&
          typeof row.build === 'string' &&
          !Array.isArray(row.gear_keys) &&
          !keys.has(liveGearKey(row)),
      );
      async function worker() {
        while (!cancelled && pending.length) {
          const row = pending.shift();
          try {
            const payload = await loadBuild(row);
            if (!cancelled && liveGeneration.value === generation)
              keys.set(liveGearKey(row), payload.build.items.map(itemGearKey));
          } catch {
            /* A missing public build has no gear estimate. */
          }
        }
      }
      await Promise.all(Array.from({ length: Math.min(3, pending.length) }, worker));
    },
    { immediate: true },
  );
  return computed(() => {
    const generation = liveGeneration.value;
    const keys = generation && cache.value.generation === generation ? cache.value.keys : null;
    return Object.fromEntries(
      heroes.value.map((row) => {
        // Embedded gear belongs to this ranking row. In Wayback a missing
        // row is unknown, never a request for the mutable live profile.
        const items = Array.isArray(row.gear_keys)
          ? row.gear_keys.map((item, i) => gearKey([...item, row.gear_forge?.[i]]))
          : (keys?.get(liveGearKey(row)) ?? []);
        const quoted = items.map((key) => prices.value?.get(key)).filter(Boolean);
        return [
          row.hero,
          {
            total: items.length,
            count: quoted.length,
            unknownVariant: quoted.some((price) => price.unknownVariant),
            value: quoted.reduce((sum, price) => sum + price.value, 0),
          },
        ];
      }),
    );
  });
}

export function compareGearValues(a, b, values, ascending) {
  const first = values[a.hero],
    second = values[b.hero];
  if (!first?.count || !second?.count)
    return Number(!first?.count) - Number(!second?.count) || a.rank - b.rank;
  return (ascending ? first.value - second.value : second.value - first.value) || a.rank - b.rank;
}
