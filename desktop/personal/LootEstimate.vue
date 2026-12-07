<script setup>
import './hudSection.css';
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue';
import HudDataTable from './HudDataTable.vue';
import { locale } from '../locale';
import { coinIcon, coinName, itemIcon } from '../marketArt';
import drops from '../uniqueDrops.json';
import catalogue from '../guides/cubeItems.json';
import { loadHistory } from '../history';
import { historicalFloors } from './historicalFloors.mjs';
import {
  compactRiftMaterialRates,
  lootEstimate,
  unassignedWalletObservations,
} from './lootEstimate.mjs';
import { isPinnacleFragment, pinnacleFragmentName } from './pinnacleFragments.mjs';
const props = defineProps({
  sessions: { type: Array, default: undefined },
  quotes: { type: Object, default: undefined },
  date: { type: String, default: undefined },
  compact: Boolean,
  pinnedCoins: { type: Array, default: () => [] },
});
const tr = (en, ru) => (locale.value === 'ru' ? ru : en);
const names = new Map(catalogue.uniques.map((i) => [i.id, i]));
const supported = (id) =>
  names.has(id) ||
  isPinnacleFragment(id) ||
  id.startsWith('rune_') ||
  id.startsWith('Sigil ') ||
  id === 'Core Sigil';
const stats = computed(() =>
  lootEstimate(props.sessions, props.quotes, props.date, Date.now(), supported),
);
const materialRates = computed(() =>
  props.compact ? compactRiftMaterialRates(stats.value.rows, props.pinnedCoins) : [],
);
const history = shallowRef({});
const details = ref(null);
let fetching = false;
let historyTimer;
async function refreshHistory() {
  if (props.quotes?.offline || !details.value?.open || document.hidden || fetching) return;
  fetching = true;
  try {
    history.value = historicalFloors(await loadHistory());
  } catch {
    // Keep the last available prices when the history request fails.
  } finally {
    fetching = false;
  }
}
function openBreakdown() {
  clearInterval(historyTimer);
  if (!details.value?.open) return;
  void refreshHistory();
  historyTimer = setInterval(refreshHistory, 300000);
}
onMounted(() => document.addEventListener('visibilitychange', refreshHistory));
onUnmounted(() => {
  clearInterval(historyTimer);
  document.removeEventListener('visibilitychange', refreshHistory);
});
const chase = computed(() =>
  stats.value.rows.filter(
    (r) => r.kind === 'item' && drops[r.id]?.flags?.includes('Chase') && r.hour,
  ),
);
const fragmentCount = computed(() =>
  stats.value.rows.reduce((n, r) => n + (isPinnacleFragment(r.id) ? r.hour : 0), 0),
);
const walletEvidence = computed(() => unassignedWalletObservations(props.sessions));
const walletTitle = computed(() =>
  [
    tr(
      'Wallet changed; origin not confirmed. These amounts are not added as extra loot.',
      'Баланс изменился, источник не подтверждён. Эти суммы не добавлены как новый дроп.',
    ),
    ...walletEvidence.value.map(({ id, amount }) => coinName(id) + ' +' + amount),
  ].join('\n'),
);
const scope = ref('hour');
const breakdown = computed(() =>
  stats.value.rows.filter(
    (r) => scope.value === 'all' || (r.hour > 0 && (scope.value !== 'unpriced' || r.rate === null)),
  ),
);
const name = (r) => {
  if (r.kind === 'coin') return coinName(r.id);
  if (names.has(r.id)) return names.get(r.id).name;
  if (isPinnacleFragment(r.id)) return pinnacleFragmentName(r.id, locale.value);
  if (r.id.startsWith('rune_jw_')) {
    const [, , family, tier] = r.id.split('_');
    const jewel = catalogue.jewels.find(
      (j) => j.family.toLowerCase() === family && j.tier === Number(tier),
    );
    if (jewel) return jewel.name;
  }
  return r.id
    .replace(/^rune_/, '')
    .replaceAll('_', ' ')
    .replace(/^./, (c) => c.toUpperCase());
};
const icon = (r) =>
  r.kind === 'coin' ? coinIcon(r.id) : itemIcon(names.get(r.id)?.base || r.id, r.id);
const fmt = (n) =>
  n == null
    ? '—'
    : n.toLocaleString(locale.value, { maximumFractionDigits: n > 0 && n < 0.01 ? 5 : 2 });
const confidence = (r) => {
  if (isPinnacleFragment(r.id)) return tr('No market price', 'Без рыночной цены');
  if (r.kind === 'coin' && r.id === 'rivenstone') return '';
  if ((props.quotes?.manual || r.quote?.manual) && r.kind === 'coin' && r.rate !== null)
    return tr('Manual exchange rate', 'Ручной курс');
  if (!r.quote) return tr('No comparable asks', 'Нет сопоставимых лотов');
  if (!stats.value.fresh) return tr('Snapshot older than 6 h', 'Снимок старше 6 ч');
  if (r.quote.sellers < 3) return tr('Thin market', 'Мало продавцов');
  if (r.rate === null) return tr('Prices disagree', 'Большой разброс цен');
  return '';
};
const compactTitle = computed(() =>
  [
    stats.value.unknown ? tr('Not all pickups have a price.', 'Не у всех находок есть цена.') : '',
    props.quotes?.referenceLeague
      ? tr('Reference prices', 'Справочные цены') + ' · ' + props.quotes.referenceLeague
      : '',
  ]
    .filter(Boolean)
    .join(' '),
);
const description = computed(() =>
  [
    ...chase.value.map((r) => name(r) + ' ×' + r.hour),
    ...stats.value.rows
      .filter((r) => r.hour && r.rate === null)
      .map(
        (r) =>
          name(r) +
          ' ×' +
          r.hour +
          ' · ' +
          (r.quote
            ? fmt(r.quote.low) +
              '–' +
              fmt(r.quote.high) +
              ' ◆ · ' +
              r.quote.sellers +
              ' ' +
              tr('sellers', 'продавцов')
            : tr('No quote', 'Нет цены')),
      ),
  ].join('\n'),
);
function columnValue(r, k) {
  if (k === 'name') return name(r);
  if (k === 'value')
    return r.rate === null ? null : r[scope.value === 'all' ? 'total' : 'hour'] * r.rate;
  if (k === 'ask') return r.quote?.low;
  if (k === 'sellers') return r.quote?.sellers;
  return r[k];
}
</script>
<template>
  <div
    class="loot-value"
    :class="{ 'loot-value-compact': compact }"
    :title="(compact ? compactTitle : description) || undefined"
  >
    <span>{{ tr('Loot · last hour', 'Добыча за час') }}</span>
    <strong :class="{ 'hud-money-chip': compact }"
      >{{ stats.hour !== null && (stats.converted || (compact && stats.unknown)) ? '≈ ' : ''
      }}{{ fmt(stats.hour) }} <img :src="coinIcon('rivenstone')" alt="Rivenstone"
    /></strong>
    <small
      v-for="{ id, quantity } in materialRates"
      :key="id"
      class="hud-money-chip hud-material-rate"
      :title="
        coinName(id) +
        ' · ' +
        tr('Picked up in the last 60 minutes', 'Собрано за последние 60 минут')
      "
    >
      <img :src="coinIcon(id)" :alt="coinName(id)" />
      {{ fmt(quantity) }}{{ tr('/h', '/ч') }}
    </small>
    <template v-if="!compact">
      <span v-if="chase.length">★ {{ chase.reduce((n, r) => n + r.hour, 0) }} Chase</span>
      <small v-if="quotes?.referenceLeague"
        >{{ tr('Reference prices', 'Справочные цены') }} · {{ quotes.referenceLeague }}</small
      >
      <small v-if="fragmentCount">{{ tr('Pinnacle', 'Вершина') }} ×{{ fragmentCount }}</small>
      <small v-if="stats.unknown">{{ tr('Unpriced', 'Без оценки') }} · {{ stats.unknown }}</small>
      <small v-if="walletEvidence.length" :title="walletTitle">
        {{ tr('Wallet sync · unassigned', 'Кошелёк · источник неясен') }}
      </small>
    </template>
  </div>
  <details
    v-if="!compact && (stats.rows.length || walletEvidence.length)"
    ref="details"
    class="loot-detail"
    @toggle="openBreakdown"
  >
    <summary class="hud-section-summary">
      <img :src="coinIcon('rivenstone')" alt="" /><span>{{
        tr('Loot valuation', 'Оценка добычи')
      }}</span
      ><b>{{ stats.rows.length }}</b>
    </summary>
    <div class="value-tools">
      <span
        >{{ tr('Reference value since reset', 'Справочная оценка после сброса') }}
        <strong
          >{{ fmt(stats.rows.some((r) => r.rate !== null) ? stats.total : null) }}
          <img :src="coinIcon('rivenstone')" alt="Rivenstone" /></strong
      ></span>
      <small v-if="quotes?.league && Number.isFinite(Date.parse(date))" class="quote-as-of">
        {{ tr('Quote snapshot', 'Снимок котировок') }} ·
        {{ new Date(date).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' }) }}
      </small>
      <nav class="value-scopes">
        <button
          v-for="[key, en, ru] in [
            ['hour', 'Last hour', 'За час'],
            ['unpriced', 'Unpriced', 'Без оценки'],
            ['all', 'Since reset', 'После сброса'],
          ]"
          :key="key"
          :aria-pressed="scope === key"
          @click="scope = key"
        >
          {{ tr(en, ru) }}
        </button>
      </nav>
    </div>
    <p v-if="walletEvidence.length" class="quote-as-of">
      {{ tr('Wallet gains not attributed to loot', 'Изменения кошелька без подтверждения дропа') }}
      ·
      {{ walletEvidence.map(({ id, amount }) => coinName(id) + ' +' + amount).join(' · ') }}
    </p>
    <div class="value-rows">
      <HudDataTable
        v-slot="{ row: r }"
        :rows="breakdown"
        :empty-text="tr('No pickups in this selection', 'Нет подборов в этой выборке')"
        :identify="(r) => r.kind + r.id"
        :columns="[
          ['name', 'Pickup', 'Предмет', '30%'],
          ['hour', 'Last hour', 'За час'],
          ['total', 'Since reset', 'После сброса'],
          ['rate', 'Unit price', 'За штуку'],
          ['ask', 'Asking price', 'Цена лота'],
          ['sellers', 'Sellers', 'Продавцы'],
          scope === 'all'
            ? ['value', 'At reference rates', 'По справочным курсам']
            : ['value', 'Hour value', 'Сумма за час'],
        ]"
        initial="value"
        :value="columnValue"
        ><td>
          <div class="pickup-identity">
            <img v-if="icon(r)" :src="icon(r)" alt="" />
            <span v-else class="sigil-glyph" aria-hidden="true">◇</span>
            <div>
              <span :title="drops[r.id]?.sources?.join(' · ')">{{ name(r) }}</span>
              <small v-if="drops[r.id]?.flags?.includes('Chase')">★ Chase</small>
            </div>
          </div>
        </td>
        <td>{{ fmt(r.hour) }}</td>
        <td>{{ fmt(r.total) }}</td>
        <td>
          {{ fmt(r.rate) }}
          <small v-if="r.kind === 'item' && r.rate === null && history[r.id]"
            >{{
              history[r.id].days < 3
                ? tr('Last observed ask', 'Последний лот от')
                : tr('Historical floor', 'Медиана дневных минимумов')
            }}
            {{ fmt(history[r.id].rate ?? history[r.id].last) }} ◆ <br />{{
              tr('Observed', 'Наблюдений')
            }}: {{ history[r.id].days }} {{ tr('days', 'дн.') }}</small
          >
          <small v-if="confidence(r)">{{ confidence(r) }}</small>
        </td>
        <td class="ask-cell">
          <template v-if="r.quote?.low != null"
            ><span
              >{{ fmt(r.quote.low)
              }}<template v-if="fmt(r.quote.low) !== fmt(r.quote.high)"
                >–{{ fmt(r.quote.high) }}</template
              ></span
            ><img :src="coinIcon('rivenstone')" alt="Rivenstone" /></template
          ><template v-else>—</template>
        </td>
        <td>{{ r.quote?.sellers ?? '—' }}</td>
        <td>{{ fmt(columnValue(r, 'value')) }}</td>
      </HudDataTable>
    </div>
  </details>
</template>
<style scoped>
.loot-value {
  display: flex;
  align-items: center;
  gap: 0.45em;
  flex-wrap: wrap;
  border-inline-start: 2px solid #91cbbb;
  padding-inline: 0.5em;
  font-variant-numeric: tabular-nums;
}
.loot-value-compact {
  gap: 4px 6px;
  padding: 2px 4px;
  border: 0;
  border-radius: 2px;
  background: #192a33;
}
.loot-value-compact .hud-money-chip img {
  order: -1;
  width: 1em;
  height: 1em;
  flex: none;
}
.loot-value strong {
  display: inline-flex;
  align-items: center;
  gap: 0.25em;
  flex: none;
}
.loot-value strong,
.loot-value small {
  white-space: nowrap;
}
.loot-value small,
.loot-detail small {
  color: #afc3cd;
}
img {
  width: 1.15em;
  height: 1.15em;
  vertical-align: middle;
  object-fit: contain;
}
.loot-detail {
  margin: 0.5em 0;
  overflow-x: auto;
}
.loot-detail summary {
  cursor: pointer;
}
.loot-detail table {
  width: 100%;
  font-variant-numeric: tabular-nums;
}
.loot-detail th,
.loot-detail td {
  text-align: start;
  padding: 4px;
}
.loot-detail small {
  display: block;
}
.value-rows {
  overflow: auto;
}
.value-rows thead {
  position: sticky;
  top: 0;
  background: #20333e;
}
.value-scopes {
  display: flex;
  gap: 4px;
  margin: 5px 0;
}
.value-scopes button {
  padding: 4px 8px;
  border: 1px solid #405763;
}
.pickup-identity {
  display: flex;
  align-items: center;
  gap: 9px;
  text-align: start;
}
.pickup-identity > img,
.pickup-identity > .sigil-glyph {
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  object-fit: contain;
}
.sigil-glyph {
  display: grid;
  place-items: center;
  font-size: 24px;
  color: #edce95;
}
.ask-cell {
  white-space: nowrap;
}
.ask-cell img {
  display: inline-block;
  margin-inline-start: 4px;
  vertical-align: middle;
}
.value-tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding: 6px 10px;
  background: #20323d;
}
.value-tools strong {
  white-space: nowrap;
}
.value-tools img {
  display: inline-block;
}
.value-scopes [aria-pressed='true'] {
  background: #30524e;
  color: #caf1e3;
}
</style>
