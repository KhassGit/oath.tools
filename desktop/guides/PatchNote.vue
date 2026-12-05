<script setup>
import { computed, ref, watch } from 'vue';
import { locale } from '../locale';
import EntryArt from './EntryArt.vue';
import { translate } from './catalog.mjs';
import { patchTermSegments } from './patchTermLinks.mjs';
import {
  matchesPatchQuery,
  patchComparisons,
  patchFileComparisons,
  patchKind,
} from './patchChangeExplorer.mjs';

const props = defineProps({
  entry: { type: Object, required: true },
  catalog: { type: Array, required: true },
});
defineEmits(['read']);
const msg = (line) => translate(line, locale.value);
const segments = (line) => patchTermSegments(msg(line), props.catalog);
function comparisonVisual(row) {
  const title = msg(row.term);
  const links = row.article
    ? [
        {
          text: title,
          entry: props.catalog.find(
            ({ category, id }) => category === row.article.category && id === row.article.id,
          ),
        },
      ]
    : segments(row.term);
  const entry = links.find((segment) => segment.entry && segment.text === title)?.entry;
  const art = entry && (entry.sprite != null || entry.imageSrc || entry.icon) ? entry : null;
  return { ...row, links, art };
}
const query = ref('');
const selected = ref('all');
watch(
  () => props.entry.id,
  () => {
    query.value = '';
    selected.value = 'all';
  },
);

const labels = {
  all: 'All|Все|全部|전체',
  added: 'Added|Добавили|新增|추가',
  buff: 'Buffs|Усиления|加强|상향',
  nerf: 'Nerfs|Ослабления|削弱|하향',
  fix: 'Fixes|Исправления|修复|수정',
  files: 'Game data|Данные игры|游戏数据|게임 데이터',
  change: 'Other changes|Другие изменения|其他变更|기타 변경',
  disputed: 'Disputed|Спорные данные|有争议|미확인',
};
const comparison = computed(
  () => props.entry.comparisons ?? patchComparisons[props.entry.id] ?? [],
);
const files = computed(() => props.entry.fileComparison ?? patchFileComparisons[props.entry.id]);
const filters = computed(() => {
  const available = new Set([
    ...props.entry.sections.map(([heading]) => patchKind(heading)),
    ...comparison.value.map(({ kind }) => kind),
    ...(files.value ? ['files'] : []),
  ]);
  return Object.entries(labels).filter(([id]) => id === 'all' || available.has(id));
});
const shownRows = (rows, extra = [], kind = selected.value) =>
  rows.filter(
    (row) =>
      (kind === 'all' || kind === row.kind) &&
      matchesPatchQuery(
        query.value,
        row.term,
        msg(row.aspect),
        msg(row.note || ''),
        row.before,
        row.after,
        ...extra,
      ),
  );
const shownComparisons = computed(() => shownRows(comparison.value).map(comparisonVisual));
const shownFiles = computed(() =>
  files.value
    ? shownRows(
        files.value.rows,
        [files.value.from, files.value.to, msg(labels.files)],
        selected.value === 'files' ? 'all' : selected.value,
      ).map(comparisonVisual)
    : [],
);
const comparisonGroups = computed(() =>
  [
    { id: 'guide', rows: shownComparisons.value },
    { id: 'files', rows: shownFiles.value },
  ].filter(
    ({ id, rows }) =>
      rows.length ||
      (id === 'files' &&
        files.value?.missingBaseline &&
        !query.value.trim() &&
        ['all', 'files'].includes(selected.value)),
  ),
);
const shownSections = computed(() =>
  props.entry.sections.flatMap(([heading, source]) => {
    if (selected.value !== 'all' && selected.value !== patchKind(heading)) return [];
    const lines = source
      .map((line, row) => ({ line, row }))
      .filter(({ line }) => matchesPatchQuery(query.value, msg(heading), msg(line)));
    return lines.length ? [{ heading, lines }] : [];
  }),
);
</script>

<template>
  <div class="patch-note-body">
    <p class="patch-intro">{{ msg(entry.summary) }}</p>
    <p v-if="entry.sourceLabel" class="patch-source">{{ msg(entry.sourceLabel) }}</p>
    <p v-else-if="entry.provenance" class="patch-source">
      {{ msg('Guide version|Версия руководства|指南版本|가이드 버전') }}:
      {{ entry.provenance.build }}
    </p>
    <div class="patch-tools">
      <label class="patch-search">
        <span>{{ msg('Search changes|Поиск по изменениям|搜索变更|변경 검색') }}</span>
        <input
          v-model="query"
          type="search"
          :placeholder="
            msg(
              'Skill, item, or term|Умение, предмет или термин|技能、物品或词语|스킬, 아이템 또는 용어',
            )
          "
        />
      </label>
      <div
        class="patch-filters"
        role="group"
        :aria-label="msg('Change type|Тип изменения|变更类型|변경 유형')"
      >
        <button
          v-for="[id, label] in filters"
          :key="id"
          type="button"
          :aria-pressed="selected === id"
          @click="selected = id"
        >
          {{ msg(label) }}
        </button>
      </div>
    </div>

    <section
      v-for="group in comparisonGroups"
      :key="group.id"
      class="patch-comparison"
      :data-source="group.id"
    >
      <template v-if="group.id === 'files'">
        <h2>{{ msg('From game files|Из файлов игры|来自游戏文件|게임 파일 비교') }}</h2>
        <p v-if="files.missingBaseline" class="patch-source">
          {{ msg('Comparison unavailable|Сравнение недоступно|无法比较|비교 불가') }}
        </p>
        <div class="patch-version-range">
          <span
            ><small>{{ msg('Before|Было|变更前|이전') }}</small
            ><strong>{{ files.from }}</strong></span
          >
          <span class="patch-version-arrow" aria-hidden="true">→</span>
          <span
            ><small>{{ msg('After|Стало|变更后|이후') }}</small
            ><strong>{{ files.to }}</strong></span
          >
        </div>
        <p class="patch-source">{{ msg(files.note) }}</p>
      </template>
      <template v-else>
        <h2>{{ msg('Before and after|Было и стало|变更前后|변경 전후') }}</h2>
        <p class="patch-source">
          {{
            msg(
              'Selected values from the in-game guide; not measured DPS.|Значения из игрового справочника, не измеренный DPS.|数值来自游戏指南，不是实测 DPS。|게임 내 안내서 수치이며 실측 DPS가 아닙니다.',
            )
          }}
        </p>
      </template>
      <div v-if="group.rows.length" class="patch-comparison-list">
        <article
          v-for="row in group.rows"
          :key="row.term + row.aspect"
          class="patch-change"
          :data-kind="row.kind"
        >
          <div class="patch-change-title">
            <h3>
              <EntryArt v-if="row.art" :entry="row.art" class="patch-entry-art" />
              <span v-else class="patch-entry-symbol" aria-hidden="true">◇</span>
              <template v-for="(segment, index) in row.links" :key="index">
                <button
                  v-if="segment.entry"
                  type="button"
                  class="patch-term"
                  :data-article-link="[group.id, row.term, row.aspect, index].join(':')"
                  @click="$emit('read', segment.entry)"
                >
                  {{ segment.text }}</button><template v-else>{{ segment.text }}</template>
              </template>
            </h3>
            <span class="patch-badge">{{ msg(labels[row.kind]) }}</span>
          </div>
          <div class="patch-change-measure">
            <span>{{ msg(row.aspect) }}</span>
            <span v-if="row.before !== null" class="patch-values">
              <del>{{ row.before }}</del><span aria-hidden="true">→</span
              ><strong>{{ row.after }}</strong>
            </span>
          </div>
          <p v-if="row.note" class="patch-source">{{ msg(row.note) }}</p>
        </article>
      </div>
    </section>
    <p v-if="!shownSections.length && !comparisonGroups.length" class="patch-empty" role="status">
      {{
        msg(
          'No changes match this search.|Изменений по этому запросу нет.|没有匹配的变更。|일치하는 변경사항이 없습니다.',
        )
      }}
    </p>
    <section v-for="{ heading, lines } in shownSections" :key="heading">
      <h2>{{ msg(heading) }}</h2>
      <ul>
        <li v-for="{ line, row } in lines" :key="line">
          <template v-for="(segment, index) in segments(line)" :key="index">
            <button
              v-if="segment.entry"
              class="patch-term"
              :data-article-link="[heading, row, index].join(':')"
              @click="$emit('read', segment.entry)"
            >
              {{ segment.text }}</button><template v-else>{{ segment.text }}</template>
          </template>
        </li>
      </ul>
    </section>
    <footer>
      {{
        msg(
          'Source: Broken Oath in-game Guide. Summary, not an exhaustive change list.|Источник: руководство в игре Broken Oath. Краткая сводка, не полный список изменений.|来源：Broken Oath 游戏指南。仅为摘要。|출처: Broken Oath 게임 가이드. 전체 변경 목록은 아닙니다.',
        )
      }}
    </footer>
  </div>
</template>

<style scoped>
.patch-intro {
  line-height: 1.55;
}
.patch-tools {
  display: grid;
  gap: 10px;
  padding: 12px;
  margin-block: 14px;
  background: #142532;
  border: 1px solid #344d5d;
  border-radius: 6px;
}
.patch-search {
  display: grid;
  gap: 5px;
  font-size: 13px;
  max-inline-size: 440px;
}
.patch-search input {
  inline-size: 100%;
  min-inline-size: 0;
  min-height: 34px;
  padding: 5px 9px;
  font: inherit;
  color: inherit;
  background: #12202b;
  border: 1px solid #48616e;
  border-radius: 5px;
}
.patch-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.patch-filters button {
  color: #b7c8d3;
  font: inherit;
  font-size: 12px;
  min-height: 30px;
  border: 1px solid #405967;
  border-radius: 5px;
  background: #1d2e3a;
  padding: 4px 9px;
}
.patch-filters button[aria-pressed='true'] {
  color: #d7fff1;
  border-color: #9edfcc;
  background: #24463f;
}
.patch-filters button:focus-visible,
.patch-search input:focus-visible,
.patch-term:focus-visible {
  outline: 2px solid #a6ddcc;
  outline-offset: 2px;
}
.patch-source,
.patch-empty {
  color: #aac0cd;
  font-size: 12px;
}
.patch-change .patch-source {
  margin-block: 7px 0;
}
.patch-note-body section + section,
.patch-note-body footer {
  margin-top: 16px;
}
.patch-note-body h2 {
  font-size: 15px;
  margin: 0 0 8px;
}
.patch-note-body ul {
  margin: 0;
  padding-inline-start: 20px;
  list-style: disc;
}
.patch-note-body li + li {
  margin-top: 6px;
}
.patch-note-body footer {
  color: #a4bbc8;
  font-size: 12px;
}
</style>

<style scoped src="./patchComparison.css"></style>
