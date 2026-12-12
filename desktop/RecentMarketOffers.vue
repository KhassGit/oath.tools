<script setup>
import { computed, ref } from 'vue';
import { coinIcon, coinName } from './marketArt';
import { unitPriceEntries } from './exchange';
import { t, locale } from './locale';
import { listingAge } from './listingAge.mjs';
import { localTime } from './localTime.mjs';
import { useListingClock } from './useListingAge.js';
import { recentMarketOffers } from './recentMarketOffers.mjs';

const props = defineProps({ offers: { type: Array, default: () => [] } });
const clock = useListingClock();
const limit = ref(4);
const recent = computed(() => recentMarketOffers(props.offers, clock.value));
</script>

<template>
  <section v-if="recent.length" class="recent-market-offers">
    <h3>{{ t('Недавно исчезли с рынка') }} · {{ recent.length }}</h3>
    <p>{{ t('Этих лотов нет в последнем полном снимке. Продажа не подтверждена.') }}</p>
    <ul>
      <li v-for="offer in recent.slice(0, limit)" :key="offer.id">
        <s class="old-identity">
          <span v-if="offer.title">{{ offer.title }} · </span>{{ offer.seller || '—' }}
        </s>
        <s class="old-price">
          <span v-if="!unitPriceEntries(offer.prices, offer.count).length">—</span>
          <template
            v-for="([coin, price], index) in unitPriceEntries(offer.prices, offer.count)"
            :key="coin"
          >
            <span v-if="index"> + </span>{{ price.toLocaleString(locale) }}
            <img v-if="coinIcon(coin)" :src="coinIcon(coin)" :alt="coinName(coin)" />
            <span v-else>{{ coinName(coin) }}</span>
          </template>
        </s>
        <span class="offer-times">
          <span v-if="offer.listedAt">
            {{ t('Выставлен') }}:
            <time :datetime="offer.listedAt" :title="localTime(offer.listedAt, locale)">
              {{ listingAge(offer.listedAt, clock, locale) }}
            </time>
          </span>
          <span>
            {{ t('Впервые не в снимке') }}:
            <time :datetime="offer.missingAt" :title="localTime(offer.missingAt, locale)">
              {{ listingAge(offer.missingAt, clock, locale) }}
            </time>
          </span>
        </span>
      </li>
    </ul>
    <button v-if="recent.length > limit" type="button" @click="limit += 10">
      {{ t('Показать ещё лоты') }} · {{ Math.min(10, recent.length - limit) }}
    </button>
  </section>
</template>

<style scoped>
.recent-market-offers {
  margin-top: 12px;
  padding: 8px 10px;
  border: 1px solid #394f5b;
  border-radius: 6px;
  background: #192630;
  color: #b8c5ce;
}
h3,
p {
  margin: 0 0 5px;
}
p {
  font-size: 0.84em;
}
ul {
  list-style: none;
  margin: 0;
  padding: 0;
}
li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  gap: 7px;
  align-items: baseline;
  padding: 4px 0;
  border-top: 1px solid #2e424e;
}
.old-identity {
  overflow-wrap: anywhere;
}
.old-price {
  white-space: normal;
}
.old-price img {
  vertical-align: middle;
  width: 13px;
  height: 13px;
}
.offer-times {
  display: grid;
  gap: 2px;
  font-size: 0.83em;
}
</style>
