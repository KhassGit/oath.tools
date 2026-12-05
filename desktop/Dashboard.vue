<script setup>
defineOptions({ name: 'ProjectDashboard' });
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { locale, t } from './locale';
import { visitDuration, visitEstimate, sigilName } from './personal/visitSummary.mjs';
import runCatalog from './personal/runCatalog.json';
import { income } from './personal/income.mjs';
import { coinIcon, coinName } from './marketArt';
import MarketSparkline from './MarketSparkline.vue';
import { homeSections } from './sectionNavigation';
const props = defineProps({ catalog: { type: Object, default: undefined } });
defineEmits(['open']);
const openGitHub = () => window.oath.control('github');
const stats = ref(null);
const statsUnavailable = ref(false);
const today = ref(new Date().toLocaleDateString(undefined, { dateStyle: 'long' }));
let timer,
  stopped = false;
async function refresh() {
  today.value = new Date().toLocaleDateString(undefined, { dateStyle: 'long' });
  try {
    stats.value = await window.oath.stats();
    statsUnavailable.value = false;
  } catch {
    statsUnavailable.value = true;
  } finally {
    if (!stopped) timer = setTimeout(refresh, 4000);
  }
}
onMounted(refresh);
onUnmounted(() => {
  stopped = true;
  clearTimeout(timer);
});
const farm = computed(() => stats.value?.sessions?.find((s) => s.id === stats.value.current)?.farm);
const estimate = computed(() =>
  income(farm.value ? [farm.value] : [], props.catalog?.exchange || {}),
);
const farmEndpoints = computed(() => {
  const points = estimate.value.points;
  return points.length > 1 ? [points[0], points.at(-1)] : points;
});
const format = (v) =>
  v == null ? '—' : v.toLocaleString(locale.value, { maximumFractionDigits: 2 });
const quote = computed(() => props.catalog?.exchange?.rivenstone);
const exchangeRows = computed(() =>
  Object.entries(props.catalog?.exchange || {})
    .filter(([id, q]) => id !== 'rivenstone' && (q?.buy > 0 || q?.sell > 0))
    .sort(
      ([a, x], [b, y]) =>
        (y.buyN || 0) + (y.sellN || 0) - (x.buyN || 0) - (x.sellN || 0) || a.localeCompare(b),
    )
    .slice(0, 3),
);
const priceText = (n) =>
  n > 0 ? n.toLocaleString(locale.value, { maximumSignificantDigits: 4 }) : '—';
const silver = computed(() =>
  farm.value?.coins ? (farm.value.coins.gloomsilver?.gain ?? 0) : null,
);
const tr = (en, ru) => (locale.value === 'ru' ? ru : en);
const latest = computed(() =>
  (stats.value?.sessions || [])
    .flatMap((s) => s.visits || [])
    .reduce((last, r) => (r.pickups?.zone && (!last || r.at > last.at) ? r : last), null),
);
const latestValue = computed(
  () => latest.value && visitEstimate(latest.value, stats.value.lootQuotes, stats.value.quoteDate),
);
</script>
<template>
  <div class="dashboard">
    <header class="home-title">
      <h1>{{ t('Главная') }}</h1>
      <span>{{ today }}</span>
      <small v-if="statsUnavailable" role="status">{{
        stats
          ? tr('Showing last available tracker data', 'Показаны последние доступные данные трекера')
          : tr('Tracker unavailable', 'Трекер недоступен')
      }}</small>
    </header>
    <div class="summary">
      <button class="metric farm" @click="$emit('open', 'stats')">
        <span class="heading">{{ t('Фарм за сессию') }} <i>↗</i></span>
        <strong>{{
          estimate.total == null
            ? silver != null
              ? format(silver) + ' Gloomsilver'
              : t('Нет данных')
            : '≈ ' + format(estimate.total) + ' Rivenstone'
        }}</strong>
        <span v-if="estimate.perHour != null"
          >{{ t('За час') }} · {{ format(estimate.perHour) }} Rivenstone</span
        >
        <span v-if="estimate.missing.length && estimate.total != null">{{
          t('Учтена только валюта с известным курсом')
        }}</span>
        <MarketSparkline
          v-if="estimate.points.length"
          smooth
          :points="estimate.points"
          currency="Rivenstone"
          :locale="locale"
        />
        <span v-if="estimate.points.length" class="farm-axis"
          ><span v-for="point in farmEndpoints" :key="point[0]"
            >{{
              new Date(point[0] * 86400000).toLocaleTimeString(locale, {
                hour: '2-digit',
                minute: '2-digit',
              })
            }}
            · {{ format(point[1]) }} Rivenstone</span
          ></span
        >
        <span v-if="estimate.total != null" class="raw"
          >{{ t('Подобрано на картах') }} · {{ format(silver) }} Gloomsilver</span
        >
      </button>
      <button class="metric visit" :disabled="!latest" @click="$emit('open', 'visit', latest.at)">
        <span class="heading"
          ><img src="/ladder-art/rank.svg" alt="" />{{ tr('Last location', 'Последняя локация')
          }}<i>↗</i></span
        >
        <template v-if="latest"
          ><strong class="location-name"
            ><span v-for="(part, index) in latest.pickups.zone.split(/\s*·\s*/)" :key="index">{{
              part
            }}</span></strong
          >
          <span
            >{{
              new Date(latest.at).toLocaleString(locale, {
                timeZone: 'UTC',
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })
            }}
            · {{ visitDuration(latest.seconds, tr) }}</span
          >
          <span v-if="latest.pickups.guest" class="run-field"
            ><span
              >{{ tr("Host's map", 'Карта хоста') }} · RL {{ latest.pickups.level }}</span
            ></span
          >
          <span v-if="latest.pickups.guest" class="run-field"
            ><span>{{ tr('Atlas / Sigils / Core', 'Атлас / Сигилы / Ядро') }}</span
            ><b>{{ tr('No host data', 'Нет данных хоста') }}</b></span
          >
          <template v-else>
            <span class="run-field"
              ><span>{{ tr('Atlas', 'Атлас') }}</span
              ><b
                :title="
                  latest.pickups.atlasNodes?.map((id) => runCatalog.nodes[id] || id).join(', ')
                "
                >{{ latest.pickups.atlasNodes?.length ?? '—' }}
                {{ latest.pickups.atlasNodes?.length ? tr('nodes', 'узлов') : '' }}</b
              ></span
            >
            <span class="run-field"
              ><span>{{ tr('Sigils used', 'Сигилы захода') }}</span
              ><b>{{
                latest.pickups.usedSigils?.map((id) => sigilName(id).name).join(', ') ||
                (latest.pickups.usedCount ?? latest.pickups.usedSigils?.length ?? '—')
              }}</b></span
            >
            <span class="run-field"
              ><span>{{ tr('Core', 'Ядро') }}</span
              ><b>{{
                latest.pickups.coreVariant?.replace(/^core_/, '').replaceAll('_', ' ') ||
                (latest.pickups.corePressure ? 'Core' : '—')
              }}</b></span
            >
          </template>
          <span class="visit-rewards"
            ><span class="run-field"
              ><span>{{ tr('Priced loot', 'Оценённая добыча') }}</span
              ><b
                >{{ latestValue.value != null ? '≈ ' + format(latestValue.value) : '—' }}
                <img
                  v-if="latestValue.value != null"
                  :src="coinIcon('rivenstone')"
                  alt="Rivenstone"
                />
              </b>
              <small v-if="latestValue.unknown"
                >{{ tr('Unpriced', 'Без цены') }} · {{ latestValue.unknown }}</small
              >
            </span>
            <span class="run-field">
              <span>{{ tr('Gold dropped', 'Выпало золота') }}</span>
              <b v-if="latest.pickups.goldDropped != null || latest.pickups.goldPicked != null">
                {{ latest.pickups.goldDropped == null ? '≥ ' : ''
                }}{{ format(latest.pickups.goldDropped ?? latest.pickups.goldPicked) }}
                <img :src="coinIcon('gold')" alt="" />
              </b>
              <b v-else-if="latest.pickups.goldPiles"
                >{{ tr('Gold piles', 'Кучки золота') }} · {{ latest.pickups.goldPiles }}</b
              >
              <b v-else>{{ tr('Amount not logged', 'Сумма не записана') }}</b>
            </span></span
          ></template
        >
        <span v-else>{{ t('Нет данных') }}</span>
      </button>
      <button class="metric rate" @click="$emit('open', 'currency')">
        <span class="heading"
          ><img :src="coinIcon('rivenstone')" alt="" />{{ t('Валюты') }}<i>↗</i></span
        >
        <template v-if="quote?.buy > 0 || quote?.sell > 0 || exchangeRows.length">
          <span class="exchange-unit"
            ><img :src="coinIcon('gloomsilver')" alt="" /> Gloomsilver / 1</span
          >
          <span class="exchange-row exchange-head"
            ><span>{{ t('Валюта') }}</span
            ><span>{{ t('Купить за') }}</span
            ><span>{{ t('Продать за') }}</span></span
          >
          <span
            v-for="[id, q] in [
              ...(quote?.buy > 0 || quote?.sell > 0 ? [['rivenstone', quote]] : []),
              ...exchangeRows,
            ]"
            :key="id"
            class="exchange-row"
          >
            <span><img v-if="coinIcon(id)" :src="coinIcon(id)" alt="" />{{ coinName(id) }}</span
            ><b>{{ priceText(q.buy) }}</b
            ><b>{{ priceText(q.sell) }}</b>
          </span>
        </template>
        <small v-else>{{
          catalog?.date ? t('Нет предложений за Gloomsilver') : t('Нет данных')
        }}</small>
        <small v-if="catalog?.date">{{ new Date(catalog.date).toLocaleString(locale) }}</small>
      </button>
    </div>
    <nav>
      <button v-for="[id, title, desc, icon] in homeSections" :key="id" @click="$emit('open', id)">
        <img v-if="icon" :src="'./' + icon" alt="" /><strong
          v-else
          class="favorite-icon"
          aria-hidden="true"
          >★</strong
        ><span
          ><b>{{ t(title) }}</b
          ><small>{{ t(desc) }}</small></span
        ><i>›</i>
      </button>
    </nav>
    <button class="project-link" @click="openGitHub">
      GitHub <span aria-hidden="true">↗</span>
    </button>
  </div>
</template>
<style scoped>
.exchange-row {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) repeat(2, minmax(0, 1fr));
  gap: 8px;
  align-items: center;
  font-variant-numeric: tabular-nums;
}
.exchange-row > :not(:first-child) {
  text-align: right;
}
.exchange-row > span:first-child,
.exchange-unit {
  display: flex;
  align-items: center;
  gap: 6px;
}
.exchange-row img,
.exchange-unit img {
  width: 18px;
  height: 18px;
  object-fit: contain;
}
.exchange-head {
  border-bottom: 1px solid #495253;
  padding-bottom: 5px;
  font-size: 0.82em;
}
.rate small:last-child {
  margin-top: auto;
}

.dashboard {
  grid-column: 1/-1;
  min-width: 0;
  overflow: auto;
  padding: clamp(16px, 3vw, 40px);
  background: radial-gradient(ellipse at top left, #21363c, transparent 58%), #151e28;
  color: #e0e9ed;
}
.home-title {
  display: flex;
  align-items: baseline;
  gap: 14px;
  flex-wrap: wrap;
  color: #bfced6;
}
h1 {
  font-size: 2rem;
  margin: 0 0 1rem;
}
.summary,
nav {
  display: grid;
  gap: 12px;
}
.summary {
  grid-auto-rows: 1fr;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin-bottom: 22px;
}
.dashboard button {
  border: 1px solid #354952;
  border-radius: 10px;
  text-align: left;
  cursor: pointer;
  color: inherit;
  background: #20303b;
  padding: 16px;
  min-width: 0;
}
.dashboard button:hover,
.dashboard button:focus-visible {
  border-color: #85c9b8;
  background: #283e49;
}
.metric {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
}
.dashboard .farm {
  background: linear-gradient(125deg, #203f3c, #1b2b35);
}
.dashboard .rate {
  background: linear-gradient(125deg, #38352e, #222e38);
}
.heading,
nav button {
  display: flex;
  align-items: center;
  gap: 10px;
}
.heading {
  font-weight: 700;
  color: #c4dfdb;
}
.rate .heading {
  color: #efd397;
}
.heading img {
  width: 20px;
}
.metric strong {
  font-size: clamp(18px, 2.1vw, 30px);
  line-height: 1.2;
}
.metric span:not(.heading),
small {
  color: #bfced6;
}
.farm :deep(svg) {
  height: 52px;
  width: 100%;
}
.raw {
  margin-top: auto;
}
i {
  margin-left: auto;
  font-style: normal;
  color: #a6bbb9;
}
nav {
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
}
.favorite-icon {
  width: 38px;
  text-align: center;
  font-size: 30px;
  color: #e7bd77;
}
nav img {
  width: 38px;
  height: 38px;
  object-fit: contain;
}
nav span {
  display: grid;
  gap: 4px;
}
small {
  font-size: 0.84em;
}
.dashboard .project-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  margin-top: 16px;
  padding: 6px 12px;
  font: inherit;
  color: #bfced6;
  background: transparent;
}
.dashboard .metric {
  align-self: stretch;
  height: 100%;
  box-sizing: border-box;
  overflow-wrap: anywhere;
}
.dashboard .metric.visit {
  background: linear-gradient(135deg, #253b46, #1d2c37 72%);
}
.dashboard .visit .location-name {
  display: grid;
  gap: 3px;
  line-height: 1.15;
}
.location-name > span:not(:first-child) {
  font-size: 0.64em;
  font-weight: 500;
  color: #bcd3d9;
}
.visit-rewards {
  margin-top: auto;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.visit-rewards .run-field {
  display: grid;
  justify-content: start;
  gap: 4px;
  background: #192b35;
  border: 1px solid #354952;
  border-radius: 5px;
  padding: 6px 8px;
}
.visit-rewards .run-field b {
  font-size: 1.1em;
}
.run-field {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
  border-top: 1px solid #354952;
  padding-top: 4px;
}
.run-field b {
  text-align: right;
}
.run-field b:has(img) {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
  flex-shrink: 0;
}
.run-field img {
  flex: none;
  display: inline-block;
  width: 16px;
  height: 16px;
  vertical-align: middle;
}
.visit strong {
  line-height: 1.15;
}
@media (max-width: 820px) {
  .dashboard .metric {
    aspect-ratio: auto;
  }
  .summary {
    grid-template-columns: 1fr;
  }
}
.farm-axis {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 11px;
}
</style>
