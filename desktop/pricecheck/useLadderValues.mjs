import { computed, ref, watch } from 'vue';

const positive = (n) => Number.isFinite(n) && n > 0;
const newestSnapshot = (snapshots) =>
  Object.values(snapshots || {}).sort((a, b) => Date.parse(b.time) - Date.parse(a.time))[0];
const rate = (book, coin) => {
  const quote = book?.[coin];
  const value = typeof quote === 'number' ? quote : quote?.rate;
  return positive(value) ? value : undefined;
};
export function gearKey([base, uid, rarity]) {
  return JSON.stringify([base.toLowerCase(), (uid || '').toLowerCase(), rarity]);
}

// Use one observation (and its rates) for the entire table, including duplicate items.
export function gearMedians(history, book) {
  const snapshot = newestSnapshot(history);
  const ownBook = snapshot?.exchange ?? book;
  const prices = new Map();
  for (const [base, uid, rarity, , coin, median, , count] of snapshot?.rows || []) {
    const silver = coin === 'gloomsilver' ? 1 : rate(ownBook, coin);
    const value = coin === 'rivenstone' ? median : (median * silver) / rate(ownBook, 'rivenstone');
    if (!Number.isFinite(value) || value <= 0) continue;
    const key = gearKey([base, uid, rarity]);
    if (!prices.has(key) || prices.get(key).count < count) prices.set(key, { value, count });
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
    Date.parse(current.time) === Date.parse(saved?.time) &&
    rate(saved.exchange, 'rivenstone')
  ) {
    current.exchange = saved.exchange;
  }
  // Prefer the newest eligible observation, except when the scanner cannot convert
  // prices and an official saved observation in this league can.
  const source =
    current &&
    (!saved || Date.parse(current.time) >= Date.parse(saved.time)) &&
    (!current.rows.length ||
      rate(current.exchange, 'rivenstone') ||
      !rate(saved?.exchange, 'rivenstone'))
      ? current
      : saved && { ...saved, source: 'archive' };
  return source
    ? {
        time: source.time,
        saved: source.source !== 'scanner',
        capped: Boolean(source.capped),
        delayed: now - Date.parse(source.time) >= 2 * 3600000,
        prices: gearMedians({ source }, {}),
      }
    : null;
}

export function useLadderValues(heroes, requested, market, loadBuild) {
  const gear = ref(new Map());
  const prices = computed(() => market()?.prices);
  watch(
    requested,
    async (rows, _, onCleanup) => {
      let cancelled = false;
      onCleanup(() => {
        cancelled = true;
      });
      const pending = rows.filter((h) => h.has_build && !h.gear_keys && !gear.value.has(h.build));
      async function worker() {
        while (!cancelled && pending.length) {
          const h = pending.shift();
          try {
            const payload = await loadBuild(h);
            gear.value.set(
              h.build,
              payload.build.items.map((i) => gearKey([i.base, i.unique, i.rarity])),
            );
          } catch {
            /* A missing public build has no gear estimate. */
          }
        }
      }
      await Promise.all(Array.from({ length: Math.min(3, pending.length) }, worker));
    },
    { immediate: true },
  );
  return computed(() =>
    Object.fromEntries(
      heroes.value.map((h) => {
        const items = h.gear_keys?.map(gearKey) ?? gear.value.get(h.build) ?? [];
        const quoted = items.map((k) => prices.value?.get(k)).filter(Boolean);
        return [
          h.hero,
          {
            total: items.length,
            count: quoted.length,
            value: quoted.reduce((sum, p) => sum + p.value, 0),
          },
        ];
      }),
    ),
  );
}

export function compareGearValues(a, b, values, ascending) {
  const first = values[a.hero],
    second = values[b.hero];
  if (!first?.count || !second?.count)
    return Number(!first?.count) - Number(!second?.count) || a.rank - b.rank;
  return (ascending ? first.value - second.value : second.value - first.value) || a.rank - b.rank;
}
