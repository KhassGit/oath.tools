<script setup>
import MarketModifierStatus from '../MarketModifierStatus.vue';
import { marketModifierPreview } from '../marketModifierPreview.mjs';
import wikiCatalog from '../guides/cubeItems.json';
import ItemArtwork from '../ItemArtwork.vue';
import { computed, shallowRef, nextTick, onBeforeUnmount, onMounted } from 'vue';
import { locale, t } from '../locale';
import { itemIcon } from '../marketArt';
import AffixBadge from '../AffixBadge.vue';
import { formatTooltipRolls } from './tooltipRolls.mjs';
const payload = shallowRef(null);
const reference = new Map(wikiCatalog.uniques.map((item) => [item.id, item]));
const modifierPreview = computed(() => {
  const item = payload.value;
  return marketModifierPreview(item?.card?.mods, reference.get(item?.uid), item?.base, item?.uid);
});
const subtitle = computed(() => {
  const item = payload.value;
  if (!item?.card) return '';
  return [
    item.rarity && t(item.rarity),
    item.baseName || item.base,
    item.card.level != null && item.card.level !== '' ? 'ilvl ' + item.card.level : '',
  ]
    .filter(Boolean)
    .join(' · ');
});
let measured;
function measure() {
  const data = payload.value;
  const tip = document.querySelector('aside');
  if (!tip || !data) return;
  const height = tip.scrollHeight + 2;
  const next = data.serial + ':' + height;
  if (next === measured) return;
  measured = next;
  window.oath.previewHeight(data.serial, height);
}
window.oath.listen(async (data) => {
  if (data.kind !== 'lot-preview') return;
  payload.value = data;
  await nextTick();
  if (payload.value === data) measure();
});
onMounted(() => {
  window.addEventListener('resize', measure);
  window.oath.lotReady();
});
onBeforeUnmount(() => window.removeEventListener('resize', measure));
</script>
<template>
  <aside
    v-if="payload?.card"
    class="listing-card oath-item-tip"
    role="tooltip"
    :data-rarity="payload.rarity?.toLowerCase()"
  >
    <header>
      <ItemArtwork :src="itemIcon(payload.base, payload.uid)" />
      <div>
        <strong>{{
          payload.card.title ||
          payload.uniqueName ||
          payload.baseName ||
          payload.base ||
          t('Предмет')
        }}</strong><small v-if="subtitle || payload.primal"
          >{{ subtitle }}<span v-if="payload.primal" class="primal-label">Primal</span></small
        >
      </div>
    </header>
    <div v-for="(line, index) in payload.implicits" :key="index" class="lot-implicit">
      <AffixBadge kind="Implicit" /> {{ formatTooltipRolls(line) }}
    </div>
    <div v-for="(mod, n) in modifierPreview.valid" :key="n" class="lot-affix">
      <span class="lot-roll">
        {{ formatTooltipRolls(mod.text) }}
        <small v-if="mod.rivenGrowth">
          {{ t('Множитель Riven') }} ×{{
            mod.rivenGrowth.factor.toLocaleString(locale, { maximumFractionDigits: 3 })
          }}
          <template v-if="mod.rivenGrowth.estimatedRt != null">
            · {{ t('RT источника мода (оценка)') }} ≈{{ mod.rivenGrowth.estimatedRt }}
          </template>
        </small> </span
      ><span
        ><AffixBadge v-for="origin in mod.origins" :key="origin" :kind="origin" /><AffixBadge
          :kind="mod.kind" /></span
      ><b>{{ mod.rank }}</b>
    </div>
    <MarketModifierStatus :preview="modifierPreview" />
    <div v-if="payload.card.sockets > 0" class="lot-implicit">
      {{ t('Гнёзда для рун') }} · {{ payload.card.sockets }}
    </div>
    <div v-if="!payload.card.mods?.length && !payload.implicits?.length" class="lot-implicit">
      {{ t('В лоте нет модификаторов') }}
    </div>
    <footer v-if="payload.card.seller">{{ t('Продавец') }} · {{ payload.card.seller }}</footer>
  </aside>
</template>
<style scoped src="./ListingResults.css"></style>
<style scoped>
.listing-card {
  position: relative;
  inset: auto;
  width: 100%;
  margin: 0;
  max-height: 100vh;
  box-shadow: none;
}
.lot-roll {
  flex: 1;
  min-width: 0;
}
.lot-roll small {
  display: block;
  margin-top: 3px;
  color: #a4c7bf;
}
.listing-card header img {
  width: 48px;
  height: 48px;
  object-fit: contain;
}
</style>
