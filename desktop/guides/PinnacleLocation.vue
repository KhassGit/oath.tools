<script setup>
import CraftKeywords from './CraftKeywords.vue';
import { locale } from '../locale';
import { translate } from './catalog.mjs';
defineProps({
  pinnacle: { type: Object, required: true },
  entry: { type: Object, default: undefined },
});
defineEmits(['read']);
const msg = (text) => translate(text, locale.value);
</script>
<template>
  <dl class="pinnacle-location">
    <div v-if="pinnacle.land">
      <dt>{{ msg('Arena|Арена') }}</dt>
      <dd>
        <CraftKeywords exact :text="pinnacle.land" :current="entry" @read="$emit('read', $event)" />
      </dd>
    </div>
    <div>
      <dt>{{ msg('Atlas node|Узел Атласа') }}</dt>
      <dd>Pinnacle · RL {{ pinnacle.level }}+</dd>
    </div>
    <div>
      <dt>{{ msg('Entry cost|Цена входа') }}</dt>
      <dd>
        {{ pinnacle.need }} ×
        <CraftKeywords
          exact
          :text="pinnacle.fragment"
          :current="entry"
          @read="$emit('read', $event)"
        />
      </dd>
    </div>
    <div>
      <dt>{{ msg('Fragment source|Где собрать фрагменты') }}</dt>
      <dd>
        {{ msg('Riven Guardians|Стражи Ривен') }} · RL {{ pinnacle.from }}+.
        {{
          msg(
            'Catacomb Guardians at RL 160+ since Patch 104.|Стражи Катакомб с RL 160+, начиная с патча 104.',
          )
        }}
        <CraftKeywords exact text="The Pinnacle" :current="entry" @read="$emit('read', $event)" />
      </dd>
    </div>
  </dl>
</template>
<style scoped>
.pinnacle-location {
  margin: 0;
}
.pinnacle-location > div {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
  padding: 0.5rem 0;
  border-bottom: 1px solid var(--border, #364955);
}
.pinnacle-location dt {
  flex: 0 1 11rem;
}
.pinnacle-location dd {
  margin: 0;
  font-weight: 600;
}
</style>
