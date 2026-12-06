<script setup>
import { computed, ref } from 'vue';
import EntryArt from './guides/EntryArt.vue';
import LadderTooltip from './LadderTooltip.vue';
import { locale, t } from './locale';
import { pickCounts } from './pickRates.mjs';
const props = defineProps({
  profiles: { type: Array, default: undefined },
  rules: { type: Array, default: undefined },
  labelFor: { type: Function, default: undefined },
  previewFor: { type: Function, default: undefined },
});
const emit = defineEmits(['change', 'wiki', 'market']);
const ru = computed(() => locale.value === 'ru');
const search = ref('');
const tooltip = ref(null);
function preview(e, kind, id, n) {
  tooltip.value.show(e.currentTarget, {
    ...props.previewFor(kind, id),
    title: props.labelFor(kind, id),
    usage: n + ' / ' + props.profiles.length + ' · ' + rate(n),
  });
}
const kinds = ['skill', 'main', 'other', 'support', 'unique', 'item', 'key'];
const titles = computed(() =>
  ru.value
    ? [
        'Все умения',
        'Основные DPS-умения',
        'Остальные умения',
        'Связанные саппорты',
        'Уники',
        'Экипировка',
        'Ключевые пассивы',
      ]
    : [
        'All skills',
        'Main DPS skills',
        'Other skills',
        'Linked supports',
        'Uniques',
        'Equipment',
        'Keystones',
      ],
);
const included = computed(() => props.rules.filter((r) => !r.exclude));
function excluded(kind, id) {
  return props.rules.some((r) => r.kind === kind && r.id === id && r.exclude);
}
const lists = computed(() =>
  Object.fromEntries(
    kinds.map((kind) => {
      const rows = pickCounts(props.profiles, kind, props.rules);
      const pinned = props.rules
        .filter((r) => r.kind === kind && (r.exclude || !rows.some(([id]) => id === r.id)))
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
      for (const r of pinned) {
        const existing = rows.findIndex(([id]) => id === r.id);
        if (existing !== -1) rows.splice(existing, 1);
        rows.splice(r.position ?? 0, 0, [r.id, 0]);
      }
      return [kind, rows];
    }),
  ),
);
const rate = (n) =>
  new Intl.NumberFormat(locale.value, { style: 'percent', maximumFractionDigits: 1 }).format(
    props.profiles.length ? n / props.profiles.length : 0,
  );
function toggle(kind, id, exclude) {
  tooltip.value?.close();
  const prev = props.rules.find((r) => r.kind === kind && r.id === id);
  const next = props.rules.filter((r) => r !== prev);
  if (prev?.exclude !== exclude)
    next.push({ kind, id, exclude, position: lists.value[kind].findIndex(([key]) => key === id) });
  emit('change', next);
}
</script>
<template>
  <section class="pick-panel">
    <header>
      <h2>{{ t('Фильтры билдов') }}</h2>
      <span class="build-count"
        >{{ profiles.length.toLocaleString(ru ? 'ru' : 'en') }}
        {{ ru ? '· билдов' : 'builds' }}</span
      >
    </header>
    <slot />
    <input
      v-model="search"
      class="facet-search"
      type="search"
      :placeholder="ru ? 'Найти в списках' : 'Find in lists'"
      :aria-label="ru ? 'Найти в списках' : 'Find in lists'"
    />
    <div v-if="included.length" class="picks">
      <div v-for="r in included" :key="r.kind + r.id" class="pick-actions">
        <button
          class="remove-pick"
          :aria-label="(ru ? 'Снять фильтр ' : 'Remove filter ') + labelFor(r.kind, r.id)"
          @click="toggle(r.kind, r.id, false)"
        >
          <span>{{ labelFor(r.kind, r.id) }}</span><b aria-hidden="true">×</b>
        </button>
        <button
          v-if="previewFor(r.kind, r.id)?.category"
          @click="emit('wiki', previewFor(r.kind, r.id).wiki || previewFor(r.kind, r.id))"
        >
          Wiki ↗
        </button>
        <button
          v-if="previewFor(r.kind, r.id)?.market"
          @click="emit('market', previewFor(r.kind, r.id).market)"
        >
          Market ↗
        </button>
      </div>
    </div>
    <div class="facets">
      <section v-for="(kind, i) in kinds" :key="kind">
        <h3>{{ titles[i] }}</h3>
        <div class="scroll">
          <div
            v-for="[id, n] in lists[kind].filter(([id]) =>
              labelFor(kind, id).toLowerCase().includes(search.trim().toLowerCase()),
            )"
            :key="id"
            class="pick"
            :class="{ excluded: excluded(kind, id) }"
          >
            <button
              :style="{ '--fill': (profiles.length ? (100 * n) / profiles.length : 0) + '%' }"
              :aria-pressed="rules.some((r) => r.kind === kind && r.id === id && !r.exclude)"
              @click="toggle(kind, id, false)"
              @mouseenter="preview($event, kind, id, n)"
              @mouseleave="tooltip.close()"
              @focus="preview($event, kind, id, n)"
              @blur="tooltip.close()"
            >
              <EntryArt
                v-if="previewFor(kind, id)?.sprite != null || previewFor(kind, id)?.imageSrc"
                :entry="previewFor(kind, id)"
              /><span>{{ labelFor(kind, id) }}</span
              ><b>{{ rate(n) }}</b></button
            ><button
              :aria-pressed="excluded(kind, id)"
              :aria-label="
                (excluded(kind, id)
                  ? ru
                    ? 'Снять исключение: '
                    : 'Remove exclusion: '
                  : ru
                    ? 'Исключить '
                    : 'Exclude ') + labelFor(kind, id)
              "
              :title="
                excluded(kind, id)
                  ? ru
                    ? 'Снять исключение'
                    : 'Remove exclusion'
                  : ru
                    ? 'Исключить'
                    : 'Exclude'
              "
              @click="toggle(kind, id, true)"
            >
              ⊘
            </button>
          </div>
        </div>
      </section>
    </div>
  </section>
  <LadderTooltip ref="tooltip" />
</template>
<style scoped>
.pick-panel {
  padding: 14px;
  border: 1px solid #354b59;
  border-radius: 8px;
  background: #1a2934;
  margin: 12px 0;
}
.pick-panel header,
.picks {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.pick-panel header span {
  color: #a7bac5;
}
.pick-panel .facet-search {
  margin-left: auto;
}
.facets {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 205px), 1fr));
  gap: 14px;
}
.scroll {
  max-height: 198px;
  overflow: auto;
}
.pick {
  display: flex;
  gap: 2px;
  margin-bottom: 3px;
}
.pick button:first-child {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 5px;
  background: linear-gradient(to right, #294440 var(--fill), #202f39 var(--fill));
  text-align: left;
}
.pick span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.pick b {
  color: #a5e0d0;
}
.pick button[aria-pressed='true'] {
  outline: 1px solid #89d3c0;
  outline-offset: -1px;
}
.picks {
  margin-top: 8px;
}
.pick-panel h2 {
  margin: 0;
}
.pick-panel h3 {
  margin: 12px 0 5px;
}
.pick.excluded button {
  background: #503038;
  color: #ffd2d4;
}
.pick.excluded b {
  color: #ffb6bb;
}
.pick.excluded button[aria-pressed='true'] {
  outline-color: #de838a;
}
.pick-panel {
  margin: 0;
  padding: 12px;
}
.pick-panel .facet-search {
  width: 100%;
  margin: 3px 0;
  padding: 6px 8px;
  background: #12202a;
  border: 1px solid #405662;
  border-radius: 4px;
  color: inherit;
}
.facets {
  grid-template-columns: minmax(0, 1fr);
  gap: 4px;
}
.pick button:first-child {
  padding: 5px 6px;
  background:
    linear-gradient(to right, #659e91 var(--fill), transparent var(--fill)) left bottom/100% 2px
      no-repeat,
    #202f39;
}
.pick button:last-child {
  padding: 0 5px;
  color: #a9bcc7;
}
.pick.excluded button {
  background: #503038;
}
.pick-panel,
.facets > section,
.scroll {
  min-width: 0;
}
.pick-panel {
  box-sizing: border-box;
}
.pick-panel .facet-search {
  box-sizing: border-box;
  min-width: 0;
  max-width: 100%;
}
.facets > section + section {
  padding-top: 8px;
  border-top: 1px solid #354752;
}
.pick button:first-child span {
  flex: 1;
}
.pick .entry-art {
  width: 20px;
  height: 20px;
}
.pick button:first-child span {
  min-width: 0;
}
.pick-panel header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  align-items: baseline;
}
.pick-panel header h2 {
  font-size: 15px;
  line-height: 1.2;
}
.pick-panel header .build-count {
  font-size: 11px;
  color: #a6bbc5;
  font-variant-numeric: tabular-nums;
}
.pick-panel .facet-search {
  grid-column: 1/-1;
  margin: 0;
  height: 32px;
}
.pick-panel .facet-search:focus-visible {
  outline: 1px solid #85cdb8;
  outline-offset: 0;
  border-color: transparent;
}
.pick-actions {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  max-width: 100%;
}
.pick-actions button {
  padding: 4px 7px;
  border-radius: 4px;
  font-size: 12px;
  background: transparent;
  color: #a6c4ce;
}
.pick-actions .remove-pick {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: 100%;
  background: #213d3b;
  color: #b9e8d7;
  border: 1px solid #385b55;
}
.remove-pick span {
  overflow-wrap: anywhere;
}
.remove-pick b {
  font-weight: 400;
}
.pick-actions button:hover {
  background: #324655;
}
</style>
