<script setup>
import ItemArtwork from '../ItemArtwork.vue';
import '../marketMods.css';
import { formatUniqueMod, hasDisplayableUniqueMod } from './formatUniqueMod.mjs';
import AffixBadge from '../AffixBadge.vue';
import { itemIcon } from '../marketArt';
import catalogue from './cubeItems.json';
import { computed } from 'vue';
import { baseProperties } from './baseProperties.mjs';
import { locale } from '../locale';
const props = defineProps({ uid: { type: String, default: undefined }, artwork: Boolean });
const items = new Map(catalogue.uniques.map((item) => [item.id, item]));
const bases = new Map(catalogue.bases.map((item) => [item.id, item]));
const item = computed(() => items.get(props.uid));
const baseLines = computed(() => baseProperties(item.value?.base, locale.value));
const implicits = computed(() => bases.get(item.value?.base)?.implicit || []);
const mods = computed(() => (item.value?.lines || []).filter(hasDisplayableUniqueMod));
function roll(line) {
  const ranges = [];
  if (line.lo !== line.hi) ranges.push(line.lo + '–' + line.hi);
  if (line.lo2 !== line.hi2) ranges.push(line.lo2 + '–' + line.hi2);
  return ranges.join(' / ') || (locale.value === 'ru' ? 'Фикс.' : 'Fixed');
}
</script>
<template>
  <section v-if="item" class="unique-facts" :class="{ 'with-art': artwork }">
    <div v-if="artwork" class="art-well">
      <ItemArtwork :src="itemIcon(item.base, item.id)" :alt="item.name" />
    </div>
    <div class="facts-body">
      <div v-if="baseLines.length || implicits.length || mods.length" class="item-tooltip">
        <ul
          v-if="baseLines.length"
          class="tooltip-base"
          :aria-label="locale === 'ru' ? 'Базовые характеристики' : 'Base stats'"
        >
          <li v-for="line in baseLines" :key="line">{{ line }}</li>
        </ul>
        <ul
          v-if="implicits.length"
          class="implicit"
          :aria-label="locale === 'ru' ? 'Свойства базы' : 'Base implicits'"
        >
          <li v-for="line in implicits" :key="line">{{ line }}</li>
        </ul>
        <div v-if="mods.length" class="roll-table">
          <div class="roll-head">
            <span>{{ locale === 'ru' ? 'Уникальные свойства' : 'Unique modifiers' }}</span>
            <span>{{ locale === 'ru' ? 'Разброс' : 'Roll range' }}</span>
          </div>
          <ul class="readable-mods">
            <li v-for="(line, index) in mods" :key="index">
              <span>{{ formatUniqueMod(line) }}</span><AffixBadge kind="Unique" /><span
                class="roll-value"
                >{{ roll(line) }}</span
              >
            </li>
          </ul>
        </div>
      </div>
      <p v-if="uid === 'halo_of_the_restless_saint'" role="note">
        {{
          locale === 'ru'
            ? 'Урон стоя: каталог 30–35%, патчноут 102 — 12–14%. Фактический ролл в игре не подтверждён.'
            : 'Standing-still damage: catalog 30–35%, Patch 102 notes 12–14%. The actual in-game roll is unconfirmed.'
        }}
      </p>
      <p v-if="item.flavour">{{ item.flavour }}</p>
    </div>
  </section>
</template>
<style scoped>
.unique-facts {
  margin-block: 16px;
  min-width: 0;
  max-width: 76ch;
}
.unique-facts.with-art {
  display: grid;
  grid-template-columns: clamp(72px, 14%, 144px) minmax(0, 1fr);
  align-items: start;
  gap: clamp(8px, 2%, 16px);
  max-width: 100%;
}
.art-well {
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  background: #17242d;
  border: 1px solid #49545a;
  border-radius: 6px;
}
.art-well img {
  width: 86%;
  height: 86%;
  object-fit: contain;
}
.facts-body {
  container-type: inline-size;
  min-width: 0;
}
.item-tooltip {
  border: 1px solid #49545a;
  border-radius: 6px;
  background: #192630;
}
.tooltip-base,
.implicit {
  list-style: none;
  padding: 7px 10px;
  margin: 0;
  overflow-wrap: anywhere;
}
.tooltip-base {
  color: #bdcbd3;
}
.implicit {
  color: #9dc9ef;
}
.item-tooltip > * + * {
  border-block-start: 1px solid #3c4b56;
}
.roll-table {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(7ch, max-content);
  column-gap: 8px;
}
.roll-head,
.roll-table .readable-mods,
.roll-table .readable-mods li {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  column-gap: inherit;
}
.roll-head,
.roll-table .readable-mods li {
  align-items: baseline;
}
.roll-head {
  font-size: 12px;
  color: #acc0cb;
  padding: 4px 8px;
}
.roll-head span:last-child {
  grid-column: 3;
  text-align: end;
}
.roll-value {
  text-align: end;
  font-variant-numeric: tabular-nums;
  color: #e4bc76;
}
@container (max-width: 320px) {
  .roll-table {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .roll-head {
    display: none;
  }
  .roll-table .readable-mods li {
    row-gap: 4px;
  }
  .readable-mods li > span:first-child {
    grid-column: 1 / -1;
    overflow-wrap: anywhere;
  }
  .readable-mods .affix-badge {
    justify-self: start;
  }
}
.unique-facts p {
  margin: 10px 0 0;
  color: #bdab90;
  font-style: italic;
}
</style>
