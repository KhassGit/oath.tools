<script setup>
import { localTime } from './localTime.mjs';
import { computed, onUnmounted, ref, shallowRef, watch } from 'vue';
import { locale, t } from './locale';
import { coinIcon, coinName } from './marketArt';
import MarketSparkline from './MarketSparkline.vue';
import {
  dailyMarketChart,
  dailyMarketPeriod,
  marketChartDayBounds,
  marketChartDayLabel,
  marketDay,
} from './marketDailyChart.mjs';
import { historyPeriod, loadHistory } from './history';
import { selectTrendUnit, uniqueVariantTrendRow } from './pricecheck/trendSeries.mjs';
import { historyWithLiveMarket } from './marketSnapshot.mjs';
const p = defineProps({
  item: { type: Object, default: undefined },
  catalog: { type: Object, default: undefined },
  coin: { type: String, default: undefined },
  rarity: { type: String, default: undefined },
  exact: Boolean,
  forge: { type: Number, default: undefined },
});
const data = shallowRef({}),
  days = ref(
    [1, 7, 30].includes(Number(localStorage.getItem('trend-days')))
      ? Number(localStorage.getItem('trend-days'))
      : 1,
  ),
  status = ref('');
const loadFailed = computed(() => status.value === 'Не удалось загрузить историю');
watch(days, (n) => localStorage.setItem('trend-days', String(n)));
let requestVersion = 0;
async function load(background = false) {
  const version = ++requestVersion;
  if (!background) data.value = {};
  try {
    if (!background) status.value = 'Загрузка…';
    const history = await loadHistory();
    if (version !== requestVersion) return;
    data.value = history;
    status.value = '';
  } catch {
    if (version !== requestVersion) return;
    if (!background || !Object.keys(data.value).length)
      status.value = 'Не удалось загрузить историю';
  }
}
watch(
  () => [p.item?.base, p.item?.uid].join('|'),
  () => load(),
  { immediate: true },
);
const dates = computed(() => Object.keys(chartSource.value.history).sort());
const tier = computed(() => (p.exact ? 'Unique' : p.rarity || p.item.rarity));
function matchesItem(row) {
  return (
    row[0] === p.item.base &&
    row[1] === (p.exact ? p.item.uid : '') &&
    (!tier.value || row[2] === tier.value)
  );
}
const now = ref(Date.now());
const clock = setInterval(() => {
  now.value = Date.now();
}, 60000);
const refresh = () => {
  if (!document.hidden && p.item) void load(true);
};
const polling = setInterval(refresh, 300000);
document.addEventListener('visibilitychange', refresh);
onUnmounted(() => {
  requestVersion++;
  clearInterval(clock);
  clearInterval(polling);
  document.removeEventListener('visibilitychange', refresh);
});
const archived = computed(
  () => Date.parse(window.oath.leagueState().marketLeague?.end) <= now.value,
);
const chartSource = computed(() =>
  historyWithLiveMarket(
    data.value,
    archived.value ? null : p.catalog,
    window.oath.leagueState().marketLeague?.id,
    Date.now(),
  ),
);
const observedNow = computed(() =>
  Math.max(now.value, Date.parse(chartSource.value.live?.time) || 0),
);
const daily = computed(() => days.value > 1);
const observationDates = computed(() =>
  (daily.value ? dailyMarketPeriod : historyPeriod)(
    dates.value,
    days.value,
    observedNow.value,
    archived.value,
  ),
);
const metric = ref('ask');
const priceColumn = computed(() => (metric.value === 'ask' ? 6 : 5));
function quoteFor(date, currency) {
  const match = (row) => row[4] === currency && matchesItem(row);
  const snapshot = chartSource.value.history[date];
  if (p.exact && (p.forge === 0 || p.forge === 2)) {
    const row = uniqueVariantTrendRow(snapshot, p.item.base, p.item.uid, p.forge, currency);
    if (Number.isFinite(row?.[priceColumn.value])) return row;
    // Older/missing/capped variant data is a gap, never a price or an inferred zero.
    return [p.item.base, p.item.uid, 'Unique', '', currency, null, null, null];
  }
  const { rows, unusable } = snapshot;
  const valid = rows.find(
    (row) =>
      match(row) && Number.isFinite(row[priceColumn.value]) && (!daily.value || row[7] !== 0),
  );
  const found = valid || (daily.value ? rows.find(match) || unusable.find(match) : undefined);
  if (found || !snapshot.live || snapshot.capped !== false || !tier.value) return found;
  // Only a complete, newer snapshot can confirm that this item/currency has no offers.
  return [p.item.base, p.exact ? p.item.uid : '', tier.value, '', currency, null, null, 0];
}
const pickedUnit = ref('');
watch(
  () => [p.item?.base, p.item?.uid, p.rarity, p.exact, p.forge, p.coin].join('|'),
  () => (pickedUnit.value = ''),
);
const availableUnits = computed(() =>
  p.coin === 'rivenstone' ? ['rivenstone', 'gloomsilver'] : [p.coin || 'gloomsilver'],
);
const allSeries = computed(() =>
  Object.fromEntries(
    availableUnits.value.map((currency) => [
      currency,
      observationDates.value.flatMap((date) => {
        const row = quoteFor(date, currency);
        return row
          ? [{ date, price: row[priceColumn.value], rarity: row[2], count: row[7], median: row[5] }]
          : [];
      }),
    ]),
  ),
);
const series = computed(() =>
  Object.fromEntries(
    Object.entries(allSeries.value).map(([currency, points]) => [
      currency,
      points.filter((point) => Number.isFinite(point.price) && (!daily.value || point.count !== 0)),
    ]),
  ),
);
const unit = computed(() => selectTrendUnit(p.coin, pickedUnit.value, series.value));
const points = computed(() => series.value[unit.value] || []);
const chartPoints = computed(() => {
  const history = allSeries.value[unit.value] ?? [];
  const samples = history.map((v) => [
    marketDay(v.date),
    v.price,
    undefined,
    v.count,
    {
      median: v.median,
      sourceTime: chartSource.value.history[v.date].sourceTime,
      capped: chartSource.value.history[v.date].capped,
      live: chartSource.value.history[v.date].live,
      ...(!daily.value && v.count === 0 ? { state: 'empty' } : {}),
      ...(!daily.value && p.exact && v.count === null ? { state: 'invalid' } : {}),
    },
  ]);
  return daily.value
    ? dailyMarketChart(
        observationDates.value,
        samples,
        (date) => ({
          sourceTime: chartSource.value.history[date].sourceTime,
          capped: chartSource.value.history[date].capped,
          live: chartSource.value.history[date].live,
        }),
        archived.value ? undefined : observedNow.value,
      )
    : samples;
});
const currencyOptions = computed(() =>
  availableUnits.value.filter((currency) => series.value[currency]?.length),
);
const extent = computed(() => {
  const prices = points.value.map((p) => p.price);
  return prices.length ? [Math.max(...prices), Math.min(...prices)] : [];
});
const stamp = (date) =>
  daily.value
    ? marketChartDayLabel(marketDay(date), locale.value) + ' UTC'
    : localTime(date, locale.value);
const axisDates = computed(() => {
  if (!daily.value)
    return marketChartDayBounds(chartPoints.value).map((day) =>
      localTime(Math.round(day * 86400000), locale.value),
    );
  return marketChartDayBounds(chartPoints.value).map((day) =>
    marketChartDayLabel(day, locale.value),
  );
});
const newestPoint = computed(() => chartPoints.value.at(-1)?.[4]);
const liveNoQuote = computed(() => {
  const live = chartSource.value.live;
  return (
    !!live &&
    observationDates.value.includes(live.time) &&
    quoteFor(live.time, unit.value)?.[7] === 0
  );
});
const movement = computed(() => {
  const rows = points.value;
  if (rows.length < 2) return t('Один снимок');
  const first = rows[0].price,
    last = rows.at(-1).price;
  if (extent.value[0] === extent.value[1]) return t('Без изменений · 0%');
  const fraction = first
    ? new Intl.NumberFormat(locale.value, {
        style: 'percent',
        maximumFractionDigits: 2,
        signDisplay: 'exceptZero',
      }).format((last - first) / first)
    : '';
  return (
    first.toLocaleString(locale.value) +
    ' → ' +
    last.toLocaleString(locale.value) +
    (fraction ? ' · ' + fraction : '')
  );
});
function open() {
  window.oath.trend({
    base: p.item.base,
    uid: p.exact ? p.item.uid : '',
    rarity: tier.value || points.value.at(-1)?.rarity || '',
    coin: unit.value,
    metric: metric.value,
    days: days.value,
  });
}
</script>
<template>
  <section class="trend">
    <header>
      <select v-model="metric" :aria-label="t('История цены')">
        <option value="ask">{{ t('Минимальная цена') }}</option>
        <option value="median">{{ t('Медиана') }}</option>
      </select>
      <nav>
        <button v-for="n in [1, 7, 30]" :key="n" :aria-pressed="days === n" @click="days = n">
          {{ n === 1 ? '24 h' : n + ' ' + t('дн.') }}
        </button>
      </nav>
    </header>
    <div v-if="currencyOptions.length > 1" class="trend-currencies">
      <button
        v-for="currency in currencyOptions"
        :key="currency"
        type="button"
        :aria-pressed="unit === currency"
        @click="pickedUnit = currency"
      >
        {{ coinName(currency) }} · {{ stamp(series[currency].at(-1).date) }}
      </button>
    </div>
    <div v-if="loadFailed" class="history-error" role="status">
      {{ t(status) }}
      <button type="button" @click="load()">{{ t('Повторить') }}</button>
    </div>
    <button
      v-if="points.length || !loadFailed || liveNoQuote"
      class="series"
      :aria-label="t(p.exact ? 'Все варианты в рынке' : 'Открыть в рынке')"
      :title="p.exact ? t('Все варианты в рынке') : undefined"
      @click="open"
    >
      <template v-if="points.length">
        <small v-if="liveNoQuote" class="history-note">
          {{ t('Нет предложений в снимке') }}
        </small>
        <small v-if="newestPoint?.state" class="history-note">{{ t('Предыдущая цена') }}</small>
        <span class="values"
          ><b
            >{{ points.at(-1).price.toLocaleString(locale) }}
            <img v-if="coinIcon(unit)" :src="coinIcon(unit)" alt="" /> {{ coinName(unit) }}</b
          >
          <small>{{ movement }}</small></span
        >
        <span class="plot"
          ><span class="axis"
            ><span>{{ extent[0].toLocaleString(locale) }}</span
            ><span v-if="extent[0] !== extent[1]">{{
              extent[1].toLocaleString(locale)
            }}</span></span
          >
          <MarketSparkline
            smooth
            :points="chartPoints"
            :daily="daily"
            :minimum-price="metric === 'ask'"
            :currency="coinName(unit)"
            :locale="locale"
          />
          <span class="dates" :class="{ single: axisDates[0] === axisDates[1] }">
            <span>{{ axisDates[0] }}</span>
            <small v-if="daily" class="axis-zone">{{ t('Дни по UTC') }}</small>
            <span v-if="axisDates[0] !== axisDates[1]">{{ axisDates[1] }}</span>
          </span>
        </span> </template
      ><small v-else>{{
        t(liveNoQuote ? 'Нет предложений в снимке' : status || 'Нет наблюдений')
      }}</small>
    </button>
  </section>
</template>
<style scoped>
.trend {
  padding: 5px 2px;
  color: #c2d2db;
}
.trend-currencies {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin: 4px 0;
}
.trend-currencies button {
  font-size: 0.8em;
  text-align: start;
}
.history-note {
  color: #b9c9d0;
  text-align: start;
}
.history-error {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 3px 0;
}
.trend header,
.values,
.dates {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.trend nav {
  display: flex;
  gap: 2px;
}
.trend nav button,
.trend select {
  font: inherit;
  font-size: 11px;
  color: #b8cbd3;
  background: transparent;
  padding: 3px 5px;
  border: 0;
  border-radius: 4px;
}
.trend option {
  background: #1b2933;
}
.trend nav [aria-pressed='true'] {
  color: #b5edda;
  background: #29473e;
}
.series {
  width: 100%;
  display: grid;
  gap: 3px;
  text-align: left;
  padding: 3px 0;
  background: none;
  color: inherit;
}
.values b {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 14px;
  color: #d4ede2;
}
.values img {
  width: 16px;
  height: 16px;
}
.values small,
.dates {
  font-variant-numeric: tabular-nums;
  font-size: 11px;
  color: #b9c9d0;
}
.plot {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 8px;
}
.axis {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  font-size: 11px;
}
.plot .dates {
  grid-column: 2;
  margin-inline: 4%;
  flex-wrap: wrap;
  row-gap: 2px;
}
.dates.single {
  justify-content: center;
}
.dates .axis-zone {
  color: #a0b6c4;
  font-size: inherit;
}
.axis:has(:only-child) {
  justify-content: center;
}
.series .plot :deep(.spark) {
  display: block;
  width: 100%;
}
.series .plot :deep(svg) {
  display: block;
  width: 100%;
  height: 42px;
}
</style>
