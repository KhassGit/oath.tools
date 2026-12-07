<script setup>
import ItemArtwork from '../ItemArtwork.vue';
import { computed } from 'vue';
import DropSummary from '../DropSummary.vue';
import uniqueDrops from '../uniqueDrops.json';
import { itemIcon } from '../marketArt';
import { locale, t } from '../locale';
const props = defineProps({
  item: { type: Object, default: undefined },
  currentBase: { type: String, default: undefined },
  saveLabel: { type: String, default: undefined },
  saved: Boolean,
  canReport: Boolean,
  reportState: { type: String, default: '' },
  reportLabel: { type: String, default: '' },
});
defineEmits(['toggleFavorite', 'startTrade', 'togglePicker', 'toggleReport']);
function openSource(source) {
  window.oath.openDestination({ section: 'guides', wiki: { source } });
}
function openMarketItem() {
  const { base, uid, rarity } = props.item;
  window.oath.marketItem([base, uid || '', rarity || '']);
}
const artUrl = computed(() => itemIcon(props.item?.base, props.item?.uid));
const drop = computed(() => uniqueDrops[props.item?.uid]);
</script>
<template>
  <div class="itembar" :class="item?.rarity?.toLowerCase()">
    <div class="item-info">
      <component
        :is="item?.base ? 'button' : 'div'"
        class="market-identity"
        :title="
          item?.base
            ? locale === 'ru'
              ? 'Открыть предмет на рынке'
              : 'Open item on Market'
            : undefined
        "
        @click="item?.base && openMarketItem()"
      >
        <div v-if="item" class="portrait">
          <ItemArtwork :src="artUrl" :title="item.title" :alt="item.title" />
        </div>
        <div class="identity filter-name">
          <h1>
            {{
              item?.source === 'trade' ? t('Поиск предметов') : item?.title || t('Проверка цены')
            }}
          </h1>
          <span>{{
            item
              ? [
                  t(item.rarity),
                  currentBase,
                  item.family && !currentBase.includes(item.family) ? item.family : '',
                  item.ilvl ? 'ilvl ' + item.ilvl : '',
                  item.uid && (item.primal ?? item.uid.endsWith('_primal')) ? 'Primal' : '',
                ]
                  .filter(Boolean)
                  .join(' · ')
              : t('Наведи на предмет в Broken Oath и нажми Ctrl+D')
          }}</span>
          <DropSummary :drop="drop" />
        </div>
      </component>
      <div v-if="drop?.sources.length" class="item-sources">
        <button
          v-for="name in [...new Set(drop.sources.map((s) => s.split(' · ')[0]))]"
          :key="name"
          @click="openSource(name)"
        >
          {{ name }} ↗
        </button>
      </div>
    </div>
    <button
      v-if="item"
      class="pickerBtn lot-star"
      :title="saveLabel"
      :aria-label="saveLabel"
      :aria-pressed="saved"
      @click="$emit('toggleFavorite')"
    >
      {{ saved ? '★' : '☆' }}</button><button
      class="pickerBtn"
      :title="t('Поиск предметов')"
      :aria-label="t('Поиск предметов')"
      @click="$emit('startTrade')"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.7"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m16 16 4.5 4.5" />
      </svg></button
    ><button
      class="pickerBtn"
      :title="t('Выбрать предмет')"
      :aria-label="t('Выбрать предмет')"
      @click="$emit('togglePicker')"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.7"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4" />
      </svg>
    </button>
    <button
      v-if="canReport"
      type="button"
      class="pickerBtn report-button"
      :data-state="reportState"
      :title="reportLabel || t('Ошибка распознавания?')"
      :aria-label="reportLabel || t('Ошибка распознавания?')"
      :disabled="['busy', 'sent'].includes(reportState)"
      @click="$emit('toggleReport')"
    >
      <span v-if="reportState === 'busy'" aria-hidden="true">…</span>
      <span v-else-if="reportState === 'sent'" aria-hidden="true">✓</span>
      <span v-else-if="reportState" aria-hidden="true">!</span>
      <svg
        v-else
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.7"
        stroke-linecap="round"
      >
        <rect x="7" y="7" width="10" height="13" rx="5" />
        <path d="m9 7-2-3m8 3 2-3M7 11 4 9m3 5H3m4 3-3 3m13-9 3-2m-3 5h4m-4 3 3 3m-8-9v5" />
      </svg>
    </button>
  </div>
</template>
<style scoped src="./ItemCard.css"></style>
