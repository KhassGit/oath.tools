<script setup>
import PatchValues from './PatchValues.vue';
import CraftKeywords from './CraftKeywords.vue';
import { computed } from 'vue';
import { locale } from '../locale';
import { translate } from './catalog.mjs';
import { earlierCardValue } from './wikiCardPatchHistory.mjs';
import { patchArchiveImpact } from './patchArchiveImpact.mjs';

const props = defineProps({
  entry: { type: Object, required: true },
  history: { type: Array, required: true },
});
defineEmits(['read']);
const msg = (line) => translate(line, locale.value);
const flags = {
  Effectiveness: 'Weapon damage multiplier|Множитель урона оружия|武器伤害倍率|무기 피해 배율',
  Description: 'Description|Описание|描述|설명',
};
const earlier = computed(() => earlierCardValue(props.entry, props.history));
const version = ({ build, hotfix }) =>
  build + (hotfix == null ? '' : ' · ' + msg('Hotfix|Хотфикс|热修复|핫픽스') + ' ' + hotfix);
</script>

<template>
  <section v-if="history.length" class="card-patches" aria-labelledby="card-patches-title">
    <h3 id="card-patches-title">
      {{ msg('Patch history|История по патчам|版本历史|패치 변경 내역') }}
    </h3>
    <p class="patch-context">
      {{
        msg(
          'Selected changes in official game tables, not measured damage.|Выбранные изменения в официальных таблицах игры, не замеры урона.|官方游戏表的部分变更，并非实测伤害。|공식 게임 데이터의 일부 변경이며 실측 피해가 아닙니다.',
        )
      }}
    </p>
    <p v-if="earlier" class="patch-context earlier">
      {{
        msg(
          'The card above still shows the earlier multiplier.|В карточке выше пока указан прежний множитель.|上方卡片仍显示旧倍率。|위 카드에는 이전 배율이 표시됩니다.',
        )
      }}
    </p>
    <div
      v-for="group in history"
      :key="version(group.from) + ':' + version(group.to)"
      class="patch-group"
    >
      <h4>
        {{ msg('Patch|Патч|版本|패치') }} {{ version(group.to) }}
        <small>{{ version(group.from) }} → {{ version(group.to) }}</small>
      </h4>
      <dl>
        <div
          v-for="row in group.changes"
          :key="row.file + ':' + row.field"
          :class="patchArchiveImpact(row, group)"
        >
          <dt>
            <CraftKeywords
              v-if="
                row.table === 'skills' &&
                row.file === 'skills.json' &&
                row.field === 'Effectiveness'
              "
              :text="msg(flags[row.field])"
              :current="entry"
              exact
              @read="$emit('read', $event)"
            />
            <template v-else>{{ msg(flags[row.field] || row.field) }}</template>
          </dt>
          <dd><PatchValues :before="row.before" :after="row.after" /></dd>
        </div>
      </dl>
    </div>
  </section>
</template>

<style scoped>
.card-patches {
  margin: 18px 0;
  min-width: 0;
}
.card-patches h3,
.card-patches h4,
.card-patches p,
.card-patches dl {
  margin: 0;
}
.patch-context {
  padding-top: 5px;
  color: #b6c8cf;
  font-size: 0.9em;
}
.earlier {
  color: #e8c996;
}
.patch-group {
  border: 1px solid #38515e;
  border-radius: 7px;
  padding: 10px 12px;
  margin-top: 8px;
  background: #1d2e39;
}
.patch-group h4 {
  display: flex;
  flex-wrap: wrap;
  gap: 5px 12px;
  color: #e8c996;
}
.patch-group small {
  color: #b6c8cf;
  font-weight: normal;
}
.patch-group dl > div {
  margin-top: 7px;
  padding-top: 5px;
  border-top: 1px solid #38515e;
  overflow-wrap: anywhere;
}
.patch-group dd {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4px 8px;
  margin: 2px 0 0;
}
.patch-group del {
  color: #b6c8cf;
}
.patch-group .stronger {
  --patch-new-value: #a7e4ca;
}
.patch-group .weaker {
  --patch-new-value: #ffadaa;
}
</style>
