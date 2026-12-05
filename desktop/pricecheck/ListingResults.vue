<script setup>
import { LISTING_LISTED_AT } from '../listingAge.mjs';
import { localTime } from '../localTime.mjs';
import { useListingAge } from '../useListingAge.js';
import RecentMarketOffers from '../RecentMarketOffers.vue';
import { computed, ref, shallowRef, watch, onBeforeUnmount } from 'vue';
import { coinIcon, coinName } from '../marketArt';
import SearchChoice from '../SearchChoice.vue';
import { unitPriceEntries } from '../exchange';
import PriceEquivalent from '../PriceEquivalent.vue';
import { locale, t } from '../locale';
const { current, marketLeague } = window.oath.leagueState();
const referenceLabel = computed(() =>
  current.private && marketLeague
    ? t('Справочные цены публичной лиги') + ' · ' + marketLeague.name
    : '',
);
const listingAge = useListingAge();
const props = defineProps({
  display: { type: Array, default: undefined },
  previousOffers: { type: Array, default: undefined },
  emptyPriceReason: { type: String, default: '' },
  selectedCount: { type: Number, default: undefined },
  exactCount: { type: Number, default: undefined },
  emberforgedOnly: Boolean,
  coins: { type: Array, default: undefined },
  countSeller: { type: Number, default: undefined },
  showConversions: Boolean,
  catalog: { type: Object, default: undefined },
  searchBase: { type: String, default: undefined },
  loading: Boolean,
});
const primalIds = computed(() => new Set(props.catalog.primalUniques));
const currency = defineModel('currency', { type: String });
const currencyOptions = computed(() => {
  const available = new Set(props.coins);
  if (currency.value) available.add(currency.value);
  return ['', ...available].map((id) => ({
    value: id,
    label: id ? coinName(id) : t('Все валюты'),
    icon: coinIcon(id),
  }));
});
defineEmits(['toggleConversions', 'showExact']);
const section = ref(null);
const pageSize = 250;
const visibleLimit = ref(pageSize);
watch(
  () => props.display,
  () => (visibleLimit.value = pageSize),
);
function focusResults() {
  section.value?.scrollIntoView({ block: 'start' });
  section.value?.focus({ preventScroll: true });
}
function clearTip() {
  holdTip();
  lotTip.value = null;
  window.oath.lotPreview(null);
}
function dismissTip(event) {
  if (!lotTip.value) return;
  event.stopPropagation();
  clearTip();
}
function receiveCard(data) {
  if (lotTip.value?.id !== data.id) return;
  if (!data.card) {
    clearTip();
    return;
  }
  const { row, x, y, rowHeight } = lotTip.value;
  window.oath.lotPreview({
    card: data.card,
    base: row[0],
    uid: row[1],
    rarity: row[2],
    baseName: props.catalog.bases?.[row[0]],
    uniqueName: props.catalog.uniques?.[row[1]]?.[0],
    primal: primalIds.value.has(row[1]),
    implicits: props.catalog.implicits?.[row[0]] || [],
    x,
    y,
    rowHeight,
  });
}
defineExpose({ focusResults, clearTip, receiveCard });
onBeforeUnmount(clearTip);
const fmt = (n) => Number(n.toFixed(2)).toLocaleString(locale.value);
const lotTip = shallowRef(null);
let tipTimer;
function holdTip() {
  clearTimeout(tipTimer);
}
function leaveTip() {
  holdTip();
  tipTimer = setTimeout(clearTip, 120);
}
function inspectLot(row, event) {
  holdTip();
  const id = row[9]?.[0];
  if (id == null) {
    clearTip();
    return;
  }
  const rect = event.currentTarget.getBoundingClientRect();
  if (lotTip.value?.id !== id) window.oath.lotPreview(null);
  lotTip.value = { id, row, x: event.clientX, y: rect.top, rowHeight: rect.height };
  window.oath.listingCard(id);
}
</script>
<template>
  <section ref="section" class="listings" tabindex="-1">
    <h2 aria-live="polite">
      {{ t('Предложения') }} <span>{{ display.length }}</span><small v-if="selectedCount"
        >{{ t('По выбранным модам') }} · {{ selectedCount }}</small
      >
      <small
        v-if="display.length && catalog.exchange?.rivenstone?.rate"
        class="rate-note"
        :style="{ visibility: showConversions ? 'visible' : 'hidden' }"
        >1 Rivenstone ≈ {{ fmt(catalog.exchange.rivenstone.rate) }} Gloomsilver</small
      >
    </h2>

    <div class="marketbar">
      <button
        class="fx-toggle"
        :title="t('Пересчёт валют')"
        :aria-label="t('Пересчёт валют')"
        :aria-pressed="showConversions"
        @click="$emit('toggleConversions')"
      >
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="1.7"
        >
          <path d="M3 8h16l-4-4m6 12H5l4 4" />
        </svg></button
      ><SearchChoice v-model="currency" :options="currencyOptions" /><small
        >{{ t('Продавцов') }} {{ countSeller }}</small
      >
    </div>

    <small v-if="!display.length && referenceLabel" class="market-source">
      {{ referenceLabel }}
    </small>

    <table v-if="display.length" class="table-stripped">
      <colgroup>
        <col style="width: 42%" />
        <col />
        <col style="width: 3.3em" />
        <col style="width: 6.7em" />
      </colgroup>
      <thead>
        <tr v-if="referenceLabel">
          <td colspan="4" class="market-source">{{ referenceLabel }}</td>
        </tr>
        <tr>
          <th class="aw-heading">
            <div>{{ t('Цена за шт.') }} ↑</div>
          </th>
          <th>{{ t('Продавец') }}</th>
          <th>ilvl</th>
          <th class="listing-age">{{ t('Выставлен') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="(r, i) in display.slice(0, visibleLimit)"
          :key="r[9]?.[0] ?? i"
          tabindex="0"
          @mouseenter="inspectLot(r, $event)"
          @mouseleave="leaveTip"
          @focus="inspectLot(r, $event)"
          @blur="leaveTip"
          @keydown.esc="dismissTip"
        >
          <td>
            <span v-if="!unitPriceEntries(r[4], r[7]).length">—</span>
            <template v-for="([c, n], j) in unitPriceEntries(r[4], r[7])" :key="c"
              ><span v-if="j"> + </span
              ><span class="ask-price" :title="coinName(c)"
                ><img v-if="coinIcon(c)" class="coin" :src="coinIcon(c)" :alt="coinName(c)" /><b>{{
                  fmt(n)
                }}</b
                ><span class="currency-name">{{ coinName(c) }}</span></span
              ></template
            ><span v-if="primalIds.has(r[1])" class="primal-label">Primal</span
            ><PriceEquivalent
              v-if="showConversions && r[7] > 0"
              :book="catalog.exchange || {}"
              :prices="r[4]"
              :count="r[7]"
            />
          </td>
          <td>
            {{ r[5] || '—' }}<small v-if="!searchBase">{{ catalog.bases?.[r[0]] || r[0] }}</small>
          </td>
          <td>{{ r[6] ?? '—' }}</td>
          <td class="listing-age">
            <time
              v-if="listingAge(r[LISTING_LISTED_AT]) !== '—'"
              :datetime="r[LISTING_LISTED_AT]"
              :title="localTime(r[LISTING_LISTED_AT], locale)"
              >{{ listingAge(r[LISTING_LISTED_AT]) }}</time><span v-else>—</span>
          </td>
        </tr>
      </tbody>
    </table>
    <button
      v-if="display.length > visibleLimit"
      class="more-listings"
      type="button"
      @click="visibleLimit += pageSize"
    >
      {{ t('Показать ещё лоты') }} · {{ Math.min(pageSize, display.length - visibleLimit) }}
    </button>

    <p v-if="loading" class="empty">
      {{ t('Загрузка…') }}
    </p>
    <p v-else-if="!catalog.date && !display.length" class="empty">
      {{ t('Снимок рынка ещё не получен') }}
    </p>
    <p v-else-if="!display.length" class="empty">
      {{
        emptyPriceReason === 'currency'
          ? t('Для подходящих лотов указана другая валюта.')
          : emptyPriceReason === 'price'
            ? t('Фильтр цены исключил все подходящие лоты.')
            : exactCount
              ? t('В снимке есть лоты этого уника. Текущий поиск их не показывает.')
              : emberforgedOnly
                ? t('В снимке рынка нет предложений именно для этой Emberforged-версии.')
                : t('В полученном снимке нет совпадений.')
      }}
      <button v-if="exactCount" type="button" @click="$emit('showExact')">
        {{ t('Показать все лоты этого уника') }}
        · {{ exactCount }}
      </button>
      <span v-else-if="catalog.capped">{{ t('Лимит API') }}</span>
    </p>
    <RecentMarketOffers :offers="previousOffers" />
  </section>
</template>
<style scoped src="./ListingResults.css"></style>
