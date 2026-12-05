<script setup>
import { localTime } from './localTime.mjs';
import { computed, onUnmounted, ref, shallowRef, watch } from 'vue';
import { locale, t } from './locale';
import { coinIcon, coinName } from './marketArt';
import MarketSparkline from './MarketSparkline.vue';
import { dailyMarketChart, dailyMarketPeriod, marketDay } from './marketDailyChart.mjs';
import { historyPeriod, loadHistory } from './history';
import { selectTrendUnit } from './pricecheck/trendSeries.mjs';
const p = defineProps({
  item: { type: Object, default: undefined },
  coin: { type: String, default: undefined },
  rarity: { type: String, default: undefined },
  exact: Boolean,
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
  () => p.item,
  () => load(),
  { immediate: true },
);
const dates = computed(() => Object.keys(data.value).sort());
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
const daily = computed(() => days.value > 1);
const observationDates = computed(() =>
  (daily.value ? dailyMarketPeriod : historyPeriod)(
    dates.value,
    days.value,
    now.value,
    archived.value,
  ),
);
const metric = ref('ask');
const priceColumn = computed(() => (metric.value === 'ask' ? 6 : 5));
function quoteFor(date, currency) {
  const match = (row) => row[4] === currency && matchesItem(row);
  const { rows, unusable } = data.value[date];
  const valid = rows.find(
    (row) =>
      match(row) && Number.isFinite(row[priceColumn.value]) && (!daily.value || row[7] !== 0),
  );
  return valid || (daily.value ? rows.find(match) || unusable.find(match) : undefined);
}
const pickedUnit = ref('');
watch(
  () => [p.item?.base, p.item?.uid, p.rarity, p.exact, p.coin].join('|'),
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
  const history = daily.value ? (allSeries.value[unit.value] ?? []) : points.value;
  const samples = history.map((v) => [
    marketDay(v.date),
    v.price,
    undefined,
    v.count,
    { median: v.median },
  ]);
  return daily.value
    ? dailyMarketChart(
        observationDates.value,
        samples,
        (date) => ({
          sourceTime: data.value[date].sourceTime,
          capped: data.value[date].capped,
        }),
        archived.value ? undefined : now.value,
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
const stamp = (date) => (daily.value ? date.slice(0, 10) + ' UTC' : localTime(date, locale.value));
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
      v-if="points.length || !loadFailed"
      class="series"
      :aria-label="t('Открыть в рынке')"
      @click="open"
    >
      <template v-if="points.length">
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
        /></span>
        <span class="dates"
          ><span>{{ stamp(points[0].date) }}</span
          ><span v-if="points.length > 1">{{ stamp(points.at(-1).date) }}</span></span
        > </template
      ><small v-else>{{ t(status || 'Нет наблюдений') }}</small>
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
