<script setup>
import { computed } from 'vue';
import DropSummary from './DropSummary.vue';
import { wikiStatus } from './guides/wikiStatus.js';
import { dropSourcePages, worldDropPage } from './guides/craftingDatabase';
defineEmits(['read']);
import { locale, t } from './locale';
const props = defineProps({ dropInfo: { type: Object, default: undefined } });
const sources = computed(() => {
  const drop = props.dropInfo;
  if (!drop) return [];
  const visible = drop.sources.map((text) => {
    const [label] = text.split(' · ');
    return { label, note: text.slice(label.length), page: dropSourcePages.get(label) };
  });
  if (drop.pool === 'World') {
    visible.push({ label: t('Общий пул выпадения'), note: '', page: worldDropPage });
  }
  if (drop.favoured) {
    const { zone, weightMultiplier } = drop.favoured;
    visible.push({
      label: zone,
      note: ' · ×' + weightMultiplier + ' ' + t('к весу в этой зоне'),
      page: dropSourcePages.get(zone),
    });
  }
  return visible;
});
</script>
<template>
  <div v-if="dropInfo" class="drop-info">
    <DropSummary :drop="dropInfo" />
    <small
      v-if="
        !wikiStatus.verified &&
        dropInfo.sources.some((source) => /\b1\/[\d,]+|\d+(?:[.,]\d+)?%/.test(source))
      "
      role="note"
    >
      {{ locale === 'ru' ? 'Непроверенная оценка шанса дропа' : 'Unverified drop estimate' }}
    </small>
    <div v-if="sources.length" class="drop-origin">
      <small class="drop-origin-label">{{ t('Источники дропа') }}</small>
      <ul class="drop-sources">
        <li v-for="(source, i) in sources" :key="i">
          <button
            v-if="source.page"
            type="button"
            class="source-link"
            @click.stop="$emit('read', source.page)"
          >
            {{ source.label }} <span aria-hidden="true">↗</span>
          </button>
          <span v-else>{{ source.label }}</span>
          <span v-if="source.note" class="source-note">{{ source.note }}</span>
        </li>
      </ul>
    </div>
    <small v-if="!dropInfo.sources.length && !dropInfo.pool">{{
      t('Источник не подтверждён')
    }}</small>
  </div>
</template>
<style scoped>
.drop-info {
  display: grid;
  gap: 5px;
  margin: 8px 0 0;
  color: #c7c1af;
  line-height: 1.35;
}
.drop-origin-label,
.source-note {
  color: #a9bfcc;
}
.drop-sources {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 6px;
  margin: 3px 0 0;
  padding: 0;
  list-style: none;
  font-size: 0.86em;
}
.drop-sources li {
  max-width: 100%;
  padding: 2px 6px;
  border: 1px solid #3c5260;
  border-radius: 4px;
  background: #1d3039;
  overflow-wrap: anywhere;
}
.source-link {
  color: #a6ddcc;
  background: none;
  padding: 0;
  cursor: pointer;
  font: inherit;
  border: 0;
}
.source-link:hover,
.source-link:focus-visible {
  color: #d6f7ee;
  text-decoration: underline;
  text-underline-offset: 3px;
}
</style>
