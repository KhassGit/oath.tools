<script setup>
import { locale } from '../locale';
import { translate } from './catalog.mjs';

defineProps({
  entries: { type: Array, required: true },
  latestId: { type: String, required: true },
});
defineEmits(['read']);
const msg = (line) => translate(line, locale.value);
</script>

<template>
  <ol class="patch-history" role="list">
    <li v-for="entry in entries" :key="entry.id" :class="{ latest: entry.id === latestId }">
      <button type="button" class="patch-history-entry" @click="$emit('read', entry)">
        <span class="patch-history-copy">
          <span class="patch-history-title">
            <strong>{{ msg(entry.title) }}</strong>
            <small v-if="entry.id === latestId">
              {{
                msg(
                  'Latest published notes|Последний опубликованный патчноут|最新已发布的补丁说明|최근 게시된 패치 노트',
                )
              }}
            </small>
          </span>
          <span class="patch-history-summary">{{ msg(entry.summary) }}</span>
        </span>
        <span class="patch-history-arrow" aria-hidden="true">›</span>
      </button>
    </li>
  </ol>
</template>

<style scoped>
.patch-history {
  --marker-inset: 6px;
  max-width: 860px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.patch-history li {
  position: relative;
  padding: 0 0 12px 25px;
}
.patch-history li::before {
  position: absolute;
  top: 24px;
  bottom: -24px;
  inset-inline-start: var(--marker-inset);
  width: 1px;
  background: #3a5660;
  content: '';
}
.patch-history li:last-child::before {
  content: none;
}
.patch-history li::after {
  position: absolute;
  top: 20px;
  inset-inline-start: 2px;
  width: 9px;
  height: 9px;
  border: 2px solid #8db4b1;
  border-radius: 50%;
  background: #18232c;
  content: '';
}
.patch-history li.latest::after {
  border-color: #e8c286;
  background: #e8c286;
}
.patch-history-entry {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  padding: 13px 15px;
  text-align: start;
  border: 1px solid #38515d;
  border-radius: 7px;
  background: #20303b;
  color: #e5eef1;
}
.patch-history-entry:hover,
.patch-history-entry:focus-visible {
  border-color: #98d7c5;
  background: #263d46;
}
.patch-history-copy {
  display: grid;
  min-width: 0;
  gap: 4px;
  overflow-wrap: anywhere;
}
.patch-history-title {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 10px;
}
.patch-history-title small {
  padding: 1px 6px;
  border-radius: 4px;
  color: #f0cd94;
  background: #3a342d;
}
.patch-history-summary {
  color: #afc3cf;
}
.patch-history-arrow {
  color: #a7d8cb;
  font-size: 19px;
}
</style>
