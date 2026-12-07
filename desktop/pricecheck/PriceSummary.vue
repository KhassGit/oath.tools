<script setup>
import { computed, ref, watch } from 'vue';
import { unitPriceEntries } from '../exchange';
import PriceEquivalent from '../PriceEquivalent.vue';
import ItemTrend from '../ItemTrend.vue';
const { current, marketLeague } = window.oath.leagueState();
import { coinName, coinIcon } from '../marketArt';
import { t, locale } from '../locale';
const props = defineProps({
  item: { type: Object, default: undefined },
  catalog: { type: Object, default: undefined },
  offer: { type: Array, default: undefined },
  groups: { type: Array, default: undefined },
  currency: { type: String, default: undefined },
  searchBase: { type: String, default: undefined },
  searchRarity: { type: String, default: undefined },
  exactUnique: Boolean,
  showConversions: Boolean,
  exchange: { type: Object, default: undefined },
});
const emberforged = computed(() => /^Emberforged /i.test(props.item?.title));
const prices = computed(() => unitPriceEntries(props.offer?.[4], props.offer?.[7]));
const ranges = ref(false);
watch(
  () => props.item,
  () => (ranges.value = false),
);
const fmt = (n) => Number(n.toFixed(2)).toLocaleString(locale.value);
</script>
<template>
  <section class="quote-summary">
    <small v-if="current.private && marketLeague"
      >{{ t('Справочные цены публичной лиги') }} · {{ marketLeague.name }}</small
    >
    <p v-if="exactUnique && emberforged">
      {{ locale === 'ru' ? 'Только предложения Emberforged.' : 'Emberforged listings only.' }}
    </p>
    <div v-if="offer" class="offer-quote">
      <div class="offer-heading">
        <button
          v-if="groups.length"
          :aria-expanded="ranges"
          :title="t('Диапазоны цен по валютам')"
          @click="ranges = !ranges"
        >
          {{ t('Цена за шт.') }} {{ ranges ? '▴' : '▾' }}</button
        ><template v-else>{{ t('Цена за шт.') }}</template>
      </div>
      <div class="offer-amount">
        <span v-if="!prices.length">—</span>
        <span v-for="([coin, amount], i) in prices" :key="coin"
          ><em v-if="i">+</em><b>{{ fmt(amount) }}</b
          ><img v-if="coinIcon(coin)" :src="coinIcon(coin)" :alt="coinName(coin)" />{{
            coinName(coin)
          }}</span
        >
        <PriceEquivalent
          v-if="showConversions && prices.length"
          :book="exchange || {}"
          :prices="offer[4]"
          :count="offer[7]"
        />
      </div>
      <div v-if="offer[5]" class="offer-seller">
        {{ t('Продавец') }} <strong>{{ offer[5] }}</strong>
      </div>
    </div>
    <ItemTrend
      v-if="item?.base && (exactUnique || searchBase === item.base)"
      :item="item"
      :catalog="catalog"
      :coin="currency || Object.keys(offer?.[4] || {})[0]"
      :rarity="searchRarity === 'Non-unique' ? item.rarity : searchRarity"
      :exact="exactUnique"
      :forge="exactUnique ? (emberforged ? 2 : 0) : undefined"
    />
    <div v-if="groups.length && (ranges || !offer)" class="priceband">
      <div class="stats">
        <div class="sthead">
          <span>{{ t('Валюта') }}</span><span>{{ t('Лотов') }}</span
          ><span>{{ t('Мин.') }}</span
          ><span>{{ t('Медиана') }}</span
          ><span>{{ t('Макс.') }}</span>
        </div>
        <div v-for="g in groups" :key="g.c">
          <b
            ><img
              v-if="coinIcon(g.c)"
              :title="coinName(g.c)"
              class="coin"
              :src="coinIcon(g.c)"
              alt=""
            />{{ coinName(g.c) }}</b
          ><span>{{ g.n }}</span
          ><span>{{ fmt(g.min) }}</span
          ><strong>{{ fmt(g.mid) }}</strong
          ><span>{{ fmt(g.max) }}</span>
        </div>
      </div>
    </div>
  </section>
</template>
<style scoped src="./PriceSummary.css"></style>
