<script>
import { database, dropSourcePages, dropPools } from './craftingDatabase.js';
import { contextualKeywordId } from './wikiDiscovery.mjs';
const canonical = new Map(database.map((entry) => [entry.id, entry]));
const map = new Map();
for (const g of database) {
  if (g.category === 'passiveNodes') continue;
  for (const raw of [
    ...(g.aliases || []),
    ...(g.keywordAliases || []),
    ...g.title.split('|'),
    g.reference ? null : g.recipe,
  ]) {
    const word = raw?.trim().toLowerCase();
    if (
      !word ||
      word.length < 3 ||
      ['remove', 'socket', 'forge', 'scar', 'temper up', 'add'].includes(word)
    )
      continue;
    if (!map.has(word)) map.set(word, g);
    else if (map.get(word) !== g && map.get(word)?.category !== 'codex') map.set(word, null);
  }
}
for (const [word, target] of map) if (!target) map.delete(word);
for (const [source, entry] of dropSourcePages) {
  map.set(source.toLowerCase(), entry);
  const alias = source.replace(/^The /i, '').toLowerCase();
  if (!map.has(alias)) map.set(alias, entry);
}
const damageWords = new Map(
  database.filter((g) => g.category === 'damageTypes').map((g) => [g.id.slice(7), g]),
);
for (const [word, page] of damageWords) if (!map.has(word)) map.set(word, page);
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pattern = new RegExp(
  '(?<![\\p{L}\\p{N}_])(' +
    [...new Set([...map.keys(), 'rot'])]
      .sort((a, b) => b.length - a.length)
      .map(escape)
      .join('|') +
    ')(?![\\p{L}\\p{N}_])',
  'giu',
);
</script>
<script setup>
import { computed } from 'vue';
const props = defineProps({
  text: { type: String, default: undefined },
  current: { type: Object, default: undefined },
  exact: Boolean,
});
defineEmits(['read']);
const segments = computed(() =>
  (props.text || '').split(pattern).map((text, i) => {
    const word = text.toLowerCase();
    const contextual = contextualKeywordId(word, props.current?.id);
    const to =
      i % 2 && (!props.exact || text === props.text)
        ? props.current?.category === 'gems' && ['vow', 'vows'].includes(word)
          ? map.get('vow skills')
          : contextual
            ? canonical.get(contextual)
            : !props.exact && damageWords.has(word)
              ? props.current?.stat === 'Resist'
                ? database.find((g) => g.id === 'stat-Resist')
                : damageWords.get(word)
              : map.get(word)
        : null;
    return {
      text,
      to:
        to && to.id === props.current?.id && to.category === props.current?.category
          ? dropPools.get(text) || [...dropPools].find(([name]) => name.toLowerCase() === word)?.[1]
          : to,
    };
  }),
);
</script>
<template>
  <template v-for="(s, i) in segments" :key="i"
    ><button v-if="s.to" class="keyword" @click="$emit('read', s.to)">{{ s.text }}</button
    ><template v-else>{{ s.text }}</template></template
  >
</template>
<style scoped>
button.keyword {
  display: inline;
  padding: 0;
  margin: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: #a6ddcc;
  font: inherit;
  text-decoration: underline;
  text-underline-offset: 3px;
  text-decoration-thickness: 1.5px;
  cursor: pointer;
}
</style>
