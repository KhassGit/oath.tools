<script setup>
import WikiTable from './WikiTable.vue';
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue';
import { locale } from '../locale';
import AffixBadge from '../AffixBadge.vue';
import data from './cubeItems.json';
import { fits } from './cubeCraft.mjs';
import { translate } from './catalog.mjs';
import { wikiStatus } from './wikiStatus.js';
import {
  affixRefreshInterval,
  createPublicAffixCatalog,
  officialAffixRows,
} from './publicAffixCatalog.mjs';

const ru = computed(() => locale.value === 'ru');
const msg = (line) => translate(line, locale.value);
let storage;
try {
  storage = window.localStorage;
} catch {
  // This view still works with a memory-only snapshot.
}
const provider = createPublicAffixCatalog({
  installedBuild: wikiStatus.installedAffixBuild,
  storage,
});
const snapshot = shallowRef(provider.snapshot());
const rows = computed(() =>
  snapshot.value ? officialAffixRows(snapshot.value.rows, data.mods) : data.mods,
);
const source = computed(() => {
  const s = snapshot.value?.source;
  if (s?.kind === 'public')
    return (
      msg(
        'Official catalogue · Patch|Официальный каталог · Патч|官方词缀目录 · 补丁|공식 옵션 목록 · 패치',
      ) +
      ' ' +
      s.build +
      (s.hotfix ? '.' + s.hotfix : '')
    );
  if (s?.kind === 'archive')
    return (
      msg(
        'Official build archive · Patch|Официальный архив сборки · Патч|官方构建档案 · 补丁|공식 빌드 보관본 · 패치',
      ) +
      ' ' +
      s.build +
      ' (' +
      msg('hotfix not specified|хотфикс не указан|未注明热修复|핫픽스 미표기') +
      ')'
    );
  if (wikiStatus.localAffixReferenceBuild)
    return (
      msg('Local reference · Patch|Локальный справочник · Патч|本地参考 · 补丁|로컬 참고 · 패치') +
      ' ' +
      wikiStatus.localAffixReferenceBuild
    );
  return msg(
    'Bundled reference · exact version unverified|Встроенный справочник · точная версия не подтверждена|内置参考 · 版本未确认|기본 참고 · 버전 미확인',
  );
});
let timer;
let stopped = false;
let lastCheck = -Infinity;
async function refresh(force = false) {
  const now = Date.now();
  if (document.hidden || (!force && now - lastCheck < affixRefreshInterval)) return;
  lastCheck = now;
  const next = await provider.refresh();
  if (!stopped) snapshot.value = next;
}
const focus = () => refresh();
const online = () => refresh(true);
onMounted(() => {
  refresh(true);
  timer = setInterval(focus, affixRefreshInterval);
  document.addEventListener('visibilitychange', focus);
  window.addEventListener('focus', focus);
  window.addEventListener('online', online);
});
onUnmounted(() => {
  stopped = true;
  clearInterval(timer);
  document.removeEventListener('visibilitychange', focus);
  window.removeEventListener('focus', focus);
  window.removeEventListener('online', online);
});
const kind = ref('');
const side = ref('');
const availability = ref('yes');
const query = ref('');
const kinds = [...new Set(data.bases.map((b) => b.kind))].sort();
const selectedBases = computed(() => data.bases.filter((b) => b.kind === kind.value));
const matches = computed(() => {
  const keyword = query.value.trim().toLowerCase();
  return rows.value.filter(
    (m) =>
      (!side.value || m.side === side.value) &&
      (!availability.value || Boolean(m.tiers[0]) === (availability.value === 'yes')) &&
      (!kind.value || selectedBases.value.some((b) => fits(m, b))) &&
      [m.label, m.id, m.rivenId ?? '', m.group, ...m.tags].some((v) =>
        v.toLowerCase().includes(keyword),
      ),
  );
});
function roll(tier) {
  if (!tier) return '—';
  const [lo, hi, lo2, hi2] = tier;
  const range = (a, b) => (a === b ? String(a) : a + '–' + b);
  const secondary = snapshot.value ? lo2 != null && hi2 != null : lo2 || hi2;
  return range(lo, hi) + (secondary ? ' / ' + range(lo2, hi2) : '');
}
</script>
<template>
  <section class="pool">
    <h2>
      {{ ru ? 'Каталог аффиксов' : 'Affix catalogue' }}
      <small>{{ matches.length }} / {{ rows.length }}</small>
    </h2>
    <p class="catalog-source">
      <strong>{{ source }}</strong>
      <template v-if="snapshot?.cached">
        · {{ msg('Saved snapshot|Сохранённые данные|已保存快照|저장된 스냅샷') }}
      </template>
    </p>
    <p>
      {{
        msg(
          'These are declared table ranges, not bounds on final item rolls. Some defensive T0 mods can have larger final values after Riven scaling. This catalogue does not infer a Riven Tier or verify a formula.|Это диапазоны из таблиц, а не пределы значений на предметах. У некоторых защитных T0-модов итог может быть выше после масштабирования Riven. Каталог не определяет уровень Riven и не подтверждает формулы.|这里显示数据表声明的范围，不代表物品最终数值的上下限。某些防御 T0 词缀经 Riven 缩放后可超出此范围。目录不会推断 Riven 层级或验证公式。|표의 기본 범위이며 아이템 최종 수치의 상한이 아닙니다. 일부 방어 T0 옵션은 Riven 스케일링 후 더 높을 수 있습니다. 이 목록으로 Riven 단계를 추정하거나 공식을 검증하지 않습니다.',
        )
      }}
    </p>
    <div class="filters">
      <input
        v-model="query"
        type="search"
        :placeholder="ru ? 'Название или ID мода' : 'Modifier name or ID'"
        :aria-label="ru ? 'Поиск модификатора' : 'Find modifier'"
      />
      <select v-model="kind" :aria-label="ru ? 'Тип предмета' : 'Item type'">
        <option value="">{{ ru ? 'Все типы предметов' : 'All item types' }}</option>
        <option v-for="k in kinds" :key="k">{{ k }}</option>
      </select>
      <select v-model="side" :aria-label="ru ? 'Тип аффикса' : 'Affix type'">
        <option value="">{{ ru ? 'Все аффиксы' : 'Both affix types' }}</option>
        <option value="Prefix">{{ ru ? 'Префиксы' : 'Prefixes' }}</option>
        <option value="Suffix">{{ ru ? 'Суффиксы' : 'Suffixes' }}</option>
      </select>
      <select v-model="availability" :aria-label="ru ? 'Наличие T0' : 'T0 availability'">
        <option value="yes">{{ ru ? 'Есть T0' : 'Has T0' }}</option>
        <option value="no">{{ ru ? 'Без T0' : 'No T0' }}</option>
        <option value="">{{ ru ? 'Все варианты' : 'All variants' }}</option>
      </select>
    </div>
    <div class="results">
      <WikiTable
        :rows="matches"
        :headers="[
          msg('Modifier|Модификатор|词缀|옵션'),
          'T1',
          msg('T0 · declared|T0 · по таблице|T0 · 表中范围|T0 · 표의 범위'),
        ]"
        :cell="(m, i) => [m.label, m.tiers[1]?.[1], m.tiers[0]?.[1]][i]"
      >
        <template #default="{ rows: sortedRows }">
          <tr v-for="m in sortedRows" :key="m.id">
            <td>
              <AffixBadge :kind="m.side" /> {{ m.label
              }}<small
                >{{ m.id }} · {{ m.tags.join(', ')
                }}<template v-if="m.exclude.length">
                  · {{ ru ? 'кроме' : 'except' }} {{ m.exclude.join(', ') }}</template
                ></small
              >
            </td>
            <td>{{ roll(m.tiers[1]) }}</td>
            <td>{{ roll(m.tiers[0]) }}</td>
          </tr>
        </template>
        <template #empty>{{
          ru ? 'По этим фильтрам модификаторов нет.' : 'No modifiers match these filters.'
        }}</template>
      </WikiTable>
    </div>
  </section>
</template>
<style scoped>
.pool {
  margin-top: 1.25rem;
}
h2 small,
td small,
p {
  color: #afc1cb;
}
h2 small {
  font-size: 0.75rem;
  margin-left: 0.5rem;
}
.filters {
  display: flex;
  gap: 0.45rem;
  flex-wrap: wrap;
  margin: 0.75rem 0;
}
input,
select {
  background: #162630;
  color: inherit;
  border: 1px solid #405462;
  border-radius: 4px;
  padding: 0.45rem;
  max-width: 100%;
}
.results {
  max-height: 34rem;
  overflow: auto;
}
table {
  border-collapse: collapse;
  width: 100%;
  text-align: left;
}
.results :deep(th),
td {
  padding: 0.45rem;
  border-bottom: 1px solid #344650;
}
.results :deep(th) {
  position: sticky;
  top: 0;
  background: #263743;
}
td small {
  display: block;
  overflow-wrap: anywhere;
}
</style>
