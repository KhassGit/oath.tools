<script setup>
import PatchValues from './PatchValues.vue';
import CraftKeywords from './CraftKeywords.vue';
import { computed } from 'vue';
import { locale } from '../locale';
import { translate } from './catalog.mjs';
import { earlierCardValue, wikiPatchFieldLabel } from './wikiCardPatchHistory.mjs';
import { patchArchiveImpact } from './patchArchiveImpact.mjs';

const props = defineProps({
  entry: { type: Object, required: true },
  history: { type: Array, required: true },
});
defineEmits(['read']);
const msg = (line) => translate(line, locale.value);
const changeCount = computed(() =>
  props.history.reduce((total, patch) => total + patch.changes.length, 0),
);
const longValues = (row) =>
  [row.before, row.after].some((value) => typeof value === 'string' && value.length > 40);
const earlier = computed(() => earlierCardValue(props.entry, props.history));
const version = ({ build, hotfix }) =>
  build + (hotfix == null ? '' : ' · ' + msg('Hotfix|Хотфикс|热修复|핫픽스') + ' ' + hotfix);
</script>

<template>
  <section v-if="history.length" class="card-patches" aria-labelledby="card-patches-title">
    <header class="timeline-heading">
      <h3 id="card-patches-title">
        {{ msg('Patch history|История по патчам|版本历史|패치 변경 내역') }}
      </h3>
      <span class="timeline-count">
        {{ msg('Patches|Патчи|补丁|패치') }} {{ history.length }} ·
        {{ msg('Changes|Изменения|变更|변경') }} {{ changeCount }}
      </span>
    </header>
    <p class="patch-context">
      {{
        msg(
          'Recorded changes from available official archives, newest first. Table values are not measured DPS.|Подтверждённые изменения из доступных архивов, от новых к старым. Числа из таблиц не равны измеренному DPS.|按从新到旧排列，仅显示可用官方存档中记录的变更。表内数值并非实测 DPS。|사용 가능한 공식 아카이브에 기록된 변경을 최신순으로 표시합니다. 표의 수치는 실측 DPS가 아닙니다.',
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
    <ol class="patch-timeline" role="list">
      <li v-for="group in history" :key="version(group.from) + ':' + version(group.to)">
        <h4>
          {{ msg('Patch|Патч|版本|패치') }} {{ version(group.to) }}
          <small>{{ version(group.from) }} → {{ version(group.to) }}</small>
        </h4>
        <p v-if="group.truncated" class="patch-context">
          {{
            msg(
              'Partial archive comparison|Неполное сравнение архивов|部分存档对比|일부 아카이브 비교',
            )
          }}
        </p>
        <dl>
          <div
            v-for="row in group.changes"
            :key="row.file + ':' + row.field"
            :class="[patchArchiveImpact(row, group), { 'long-values': longValues(row) }]"
          >
            <dt :title="row.file + ' · ' + row.field">
              <CraftKeywords
                v-if="
                  row.table === 'skills' &&
                  row.file === 'skills.json' &&
                  row.field === 'Effectiveness'
                "
                :text="msg(wikiPatchFieldLabel(row))"
                :current="entry"
                exact
                @read="$emit('read', $event)"
              />
              <template v-else>{{ msg(wikiPatchFieldLabel(row)) }}</template>
            </dt>
            <dd><PatchValues :before="row.before" :after="row.after" /></dd>
          </div>
        </dl>
      </li>
    </ol>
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
.timeline-heading,
.patch-timeline h4 {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 12px;
}
.timeline-count,
.patch-context,
.patch-timeline small {
  color: #b6c8cf;
  font-size: 0.9em;
  font-weight: normal;
}
.patch-context {
  padding-top: 5px;
}
.earlier {
  color: #e8c996;
}
.patch-timeline {
  list-style: none;
  border: 1px solid #38515e;
  border-radius: 7px;
  padding: 0;
  margin: 8px 0 0;
  background: #1d2e39;
}
.patch-timeline > li {
  padding: 8px 12px 10px;
}
.patch-timeline > li + li {
  border-top: 1px solid #38515e;
}
.patch-timeline h4 {
  color: #f0c981;
  padding-bottom: 4px;
}
.patch-timeline dl > div {
  padding: 5px 0;
  border-top: 1px solid #38515e;
  overflow-wrap: anywhere;
}
.patch-timeline dd {
  min-width: 0;
  margin: 2px 0 0;
}
.long-values :deep(.patch-values-readable) {
  display: grid;
  gap: 2px;
}
.long-values :deep(.patch-values-readable > [aria-hidden]) {
  display: none;
}
.patch-timeline .stronger {
  --patch-new-value: #a7e4ca;
}
.patch-timeline .weaker {
  --patch-new-value: #ffadaa;
}
</style>
