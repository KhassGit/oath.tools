<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { income, recentIncome } from './income.mjs';
import { hudExchange } from './hudExchange.mjs';
import { coinIcon, coinName } from '../marketArt';
import { locale, t } from '../locale';
import LootEstimate from './LootEstimate.vue';
import MarketSparkline from '../MarketSparkline.vue';
const props = defineProps({
  sessions: { type: Array, default: undefined },
  quotes: { type: Object, default: undefined },
  quoteDate: { type: String, default: undefined },
  book: { type: Object, default: undefined },
  coins: { type: Array, default: undefined },
  hideQuote: Boolean,
  hideGraphs: Boolean,
  compact: Boolean,
});
const minimal = computed(() => props.compact && props.hideGraphs);
const ru = computed(() => locale.value === 'ru');
const uncertainRewards = computed(() =>
  (props.sessions || []).some(
    (session) => session.rewardWarnings?.depthCache > 0 || session.rewardWarnings?.oathCard > 0,
  ),
);
const quoteClock = ref(Date.now());
let quoteTick;
onMounted(() => {
  quoteTick = setInterval(() => {
    quoteClock.value = Date.now();
  }, 60000);
});
onUnmounted(() => clearInterval(quoteTick));
const exchange = computed(() =>
  hudExchange(props.book, props.quotes, props.quoteDate, Math.max(Date.now(), quoteClock.value)),
);
const exchangeLabel = computed(
  () =>
    ({
      manual: ru.value ? 'Ручной курс' : 'Manual rate',
      saved: ru.value ? 'Сохранённый курс' : 'Saved quote',
      empty: ru.value ? 'Нет лотов' : 'No offers',
      sample: ru.value ? 'Неполная выборка' : 'Incomplete sample',
      unavailable: ru.value ? 'Нет данных рынка' : 'No market data',
    })[exchange.value.status],
);
const exchangeTitle = computed(() => {
  const source = props.quotes?.referenceLeague;
  const date = exchange.value.timestamp;
  return [
    exchangeLabel.value,
    source,
    date && new Date(date).toLocaleString(locale.value, { dateStyle: 'short', timeStyle: 'short' }),
  ]
    .filter(Boolean)
    .join(' · ');
});
function cardIncome(id) {
  const result = income(props.sessions, props.book, id);
  if (!props.coins || result.total === null) return result;
  return { ...result, ...recentIncome(props.sessions, props.book, id) };
}
const cards = computed(() =>
  ['rivenstone', 'gold'].map((id) => ({
    id,
    ...cardIncome(id === 'rivenstone' ? null : id),
  })),
);
const pickups = computed(() => (props.coins || []).map((id) => ({ id, ...cardIncome(id) })));
const silver = computed(() => income(props.sessions, props.book, 'gloomsilver'));
const silverFallback = computed(() => cards.value[0].total === null && silver.value.total !== null);
const estimateLabel = computed(() =>
  ru.value ? 'Рыночная цена подобранной валюты' : 'Market value of currency pickups',
);
const silverLabel = computed(() =>
  props.book?.rivenstone?.buy > 0
    ? ru.value
      ? 'Из них серебром'
      : 'Includes silver'
    : ru.value
      ? 'Вне оценки'
      : 'Outside estimate',
);
const fmt = (n, compactFrom = 100000) =>
  n === null
    ? '—'
    : n.toLocaleString(locale.value, {
        notation: n >= compactFrom ? 'compact' : 'standard',
        maximumFractionDigits: n >= 1000 ? 1 : 2,
      });
</script>
<template>
  <div
    class="farm-charts"
    :style="{ '--columns': Math.min(3, Math.max(1, pickups.length)) }"
    :class="{
      compact,
      hideGraphs,
      single: coins?.length === 1,
      threeColumns: compact && [3, 5, 6].includes(pickups.length),
    }"
  >
    <template v-if="coins"
      ><section v-for="c in pickups" :key="c.id" :class="c.id">
        <header :title="coinName(c.id)">
          <img
            v-if="coinIcon(c.id)"
            :src="coinIcon(c.id)"
            :alt="minimal ? coinName(c.id) : ''"
          /><span v-if="!minimal || !coinIcon(c.id)">{{ coinName(c.id) }}</span>
        </header>
        <strong :title="ru ? 'Подобрано с начала замера' : 'Picked up since reset'">{{
          fmt(c.total, compact ? (c.id === 'gold' ? 1000000 : Infinity) : 100000)
        }}</strong><small
          :title="ru ? 'Темп за последние 60 минут' : 'Rate over the last 60 minutes'"
          >{{ fmt(c.perHour) }}
          {{ minimal ? (ru ? '/ч' : '/h') : ru ? 'за 60 мин' : 'last 60 min' }}</small
        >
        <MarketSparkline
          v-if="!hideGraphs && c.points.length"
          smooth
          :points="c.points"
          :currency="coinName(c.id) + (ru ? '/ч' : '/h')"
          :locale="locale"
        /></section></template
    ><template v-else>
      <section v-for="c in cards" :key="c.id" :class="c.id">
        <header v-if="c.id === 'rivenstone' && silverFallback">
          <img :src="coinIcon('gloomsilver')" alt="" />Gloomsilver
        </header>
        <header v-else>
          <img :src="coinIcon(c.id)" alt="" />{{
            c.id === 'rivenstone' ? estimateLabel : coinName(c.id)
          }}
        </header>
        <strong
          ><span v-if="c.id === 'rivenstone' && !silverFallback && c.total !== null" class="approx"
            >≈ </span
          >{{ fmt(c.id === 'rivenstone' && silverFallback ? silver.total : c.total)
          }}<span v-if="c.id === 'rivenstone' && !silverFallback && c.total !== null" class="unit">
            Rivenstone</span
          ></strong
        >
        <small v-if="c.perHour !== null">{{ fmt(c.perHour) }} {{ ru ? 'в час' : '/ hour' }}</small>
        <small v-if="c.id === 'rivenstone' && silver.perHour !== null" class="silver-hour"
          ><span v-if="!silverFallback" class="silver-label">{{ silverLabel }}</span
          ><span class="silver-value"
            ><img :src="coinIcon('gloomsilver')" alt="" />{{ fmt(silver.perHour) }}
            {{ ru ? 'серебра/ч' : 'silver/h' }}</span
          ></small
        >
        <MarketSparkline
          v-if="c.id === 'rivenstone' && silverFallback && silver.points.length"
          smooth
          :points="silver.points"
          currency="Gloomsilver"
          :locale="locale"
        />
        <MarketSparkline
          v-else-if="c.points.length"
          smooth
          :points="c.points"
          :currency="coinName(c.id)"
          :locale="locale"
        /></section
    ></template>
  </div>
  <div :class="compact ? 'hud-loot-card' : 'loot-content'">
    <small v-if="uncertainRewards" class="reward-warning" role="status">
      {{ t('Некоторые награды разлома не распознаны') }}
    </small>
    <slot name="last-item" />
    <LootEstimate
      v-if="coins"
      :sessions="sessions"
      :quotes="quotes"
      :date="quoteDate"
      :compact="compact"
      :pinned-coins="coins"
    />
    <div v-if="compact && !hideQuote" class="hud-rate" :title="exchangeTitle">
      <span class="hud-rate-label">{{ ru ? 'Курс' : 'Exchange' }}</span>
      <span v-if="exchange.rate !== null" class="hud-rate-values">
        <b class="hud-money-chip"><img :src="coinIcon('rivenstone')" alt="Rivenstone" />1</b>
        <span aria-hidden="true">≈</span>
        <b class="hud-money-chip">
          <img :src="coinIcon('gloomsilver')" alt="Gloomsilver" />{{ fmt(exchange.rate) }}
        </b>
      </span>
      <small v-if="exchangeLabel" class="hud-rate-status">{{ exchangeLabel }}</small>
    </div>
  </div>
  <template v-if="!compact">
    <div v-if="!minimal && !hideQuote" class="quote exchange" :title="exchangeTitle">
      <img :src="coinIcon('rivenstone')" alt="" />
      <span class="exchange-label">{{ ru ? 'Покупка 1 Rivenstone' : 'Buy 1 Rivenstone' }}</span>
      <span v-if="exchange.rate !== null">{{ fmt(exchange.rate) }} Gloomsilver</span>
      <small v-if="exchangeLabel">{{ exchangeLabel }}</small>
    </div>
    <small v-if="!coins && !minimal && cards[0].missing.length" class="missing"
      >{{ ru ? 'Без курса, не учтены' : 'No rate, excluded' }} ·
      {{ cards[0].missing.map(coinName).join(', ') }}</small
    >
  </template>
</template>
<style scoped>
.reward-warning {
  color: #ffd594;
  font-size: 0.85em;
}
.loot-content {
  display: contents;
}
.hud-loot-card {
  display: grid;
  gap: 2px;
  min-width: 0;
}
.hud-loot-card:empty {
  display: none;
}
.hud-rate {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 6px;
  padding: 2px 4px;
  border-radius: 2px;
  background: #192a33;
  font-variant-numeric: tabular-nums;
}
.hud-rate-label {
  color: #b4c1cc;
  font-size: 0.88em;
}
.hud-rate-values {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}
.hud-money-chip,
.hud-loot-card :deep(.hud-money-chip) {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 4px;
  border-radius: 3px;
  background: #223741;
  color: #fcf5e9;
  white-space: nowrap;
}
.hud-money-chip img {
  width: 1em;
  height: 1em;
  flex: none;
}
.hud-rate-status {
  padding: 1px 4px;
  border-radius: 3px;
  background: #22333d;
  color: #b9c9d2;
  font-size: 0.82em;
}
.quote {
  display: flex;
  align-items: center;
  gap: 0.4em;
  flex-wrap: wrap;
  padding: 0.4em 0 0.15em;
  border-top: 1px solid #536069;
  background: transparent;
  color: #bbcbd4;
  font-size: 0.94em;
}
.exchange img {
  width: 1.15em;
  height: 1.15em;
}
.exchange-label {
  font-weight: 700;
  color: #f3d899;
}
.farm-charts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.5em;
  margin: 0.4em 0;
}
section {
  --accent: #a9dfca;
  min-width: 0;
  background: #192a33;
  border-radius: 5px;
  border-top: 2px solid var(--accent);
  padding: 0.38em 0.5em;
  display: grid;
  gap: 0.12em;
}
.farm-charts.single {
  grid-template-columns: minmax(0, 1fr);
}
.farm-charts.threeColumns {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.compact section {
  border: 1px solid #35454e;
  border-top: 2px solid var(--accent);
  grid-template-rows: auto auto auto 1.5em;
}
.compact.hideGraphs {
  display: grid;
  grid-template-columns: repeat(var(--columns), max-content);
  gap: 2px;
  margin: 0;
}
.compact.hideGraphs section {
  display: flex;
  align-items: baseline;
  gap: 0.3em;
  padding: 2px 4px;
  border: 0;
  border-radius: 2px;
  white-space: nowrap;
}
.compact.hideGraphs header {
  align-self: center;
}
.compact.hideGraphs strong {
  font-size: 1em;
}
.compact.hideGraphs small {
  font-size: 0.82em;
}
.compact .spark {
  align-self: end;
  min-width: 0;
}
.gold {
  --accent: #efc575;
}
.gloomsilver {
  --accent: #b5c9e8;
}
header {
  display: flex;
  align-items: center;
  gap: 0.25em;
  font-size: 0.85em;
  color: var(--accent);
  overflow-wrap: anywhere;
}
header img,
.silver-hour img {
  width: 1em;
  height: 1em;
}
strong {
  font-size: 1.35em;
  color: #fcf5e9;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
}
small {
  color: #bacbd6;
}
.silver-hour {
  display: flex;
  align-items: center;
  gap: 0.3em;
  color: #c5d6ef;
}
.silver-hour {
  flex-wrap: wrap;
  border-top: 1px solid #36454f;
  padding-top: 0.22em;
}
.silver-value {
  display: inline-flex;
  align-items: center;
  gap: 0.25em;
  font-variant-numeric: tabular-nums;
}
.silver-label,
.unit,
.approx {
  color: #b6c8c8;
}
.unit {
  font-size: 0.58em;
  font-weight: 500;
}
.missing {
  font-size: 0.77em;
}
section :deep(svg),
.empty {
  height: 2.5em;
  width: 100%;
}
.compact section :deep(svg),
.compact .empty {
  height: 1.5em;
}
</style>
