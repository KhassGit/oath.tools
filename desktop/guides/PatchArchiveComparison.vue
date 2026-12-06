<script setup>
import { computed, ref, watch } from 'vue';
import { locale } from '../locale';
import PatchValues from './PatchValues.vue';
import CraftKeywords from './CraftKeywords.vue';
import EntryArt from './EntryArt.vue';
import { translate } from './catalog.mjs';
import { patchArchiveImpact, patchArchiveImpactLabel } from './patchArchiveImpact.mjs';
import { matchesPatchQuery } from './patchChangeExplorer.mjs';

const props = defineProps({
  snapshot: { type: Object, required: true },
  catalog: { type: Array, required: true },
  notesPending: Boolean,
});
defineEmits(['read']);
const msg = (line) => translate(line, locale.value);
const query = ref(''),
  limit = ref(6),
  copied = ref('');
watch(query, () => (limit.value = 6));
watch(
  () => props.snapshot,
  () => {
    query.value = '';
    limit.value = 6;
    copied.value = '';
  },
);
const tables = {
  skills: 'Skills|Умения|技能|스킬',
  supports: 'Supports|Саппорты|辅助技能|보조 스킬',
  passives: 'Passives|Пассивы|被动天赋|패시브',
  oath_masteries: 'Oath masteries|Мастерства клятв|誓言精通|맹세 숙련',
};
const article = (row) =>
  props.catalog.find(
    (entry) =>
      entry.id === row.id &&
      ((entry.category === 'gems' &&
        ((row.table === 'skills' && entry.group === 'active') ||
          (row.table === 'supports' && entry.group === 'support'))) ||
        (row.table === 'passives' && entry.category === 'passiveNodes')),
  );
const rows = computed(() =>
  props.snapshot.changes
    .filter((row) =>
      matchesPatchQuery(
        query.value,
        row.name,
        row.id,
        row.field,
        row.file,
        msg(tables[row.table]),
        String(row.before),
        String(row.after),
      ),
    )
    .map((row) => ({
      ...row,
      article: article(row),
      impact: patchArchiveImpact(row, props.snapshot),
    })),
);
const sources = computed(() => [...new Set(props.snapshot.changes.map((row) => row.file))]);
const version = ({ build, hotfix }) =>
  msg('Build|Сборка|构建版本|빌드') +
  ' ' +
  build +
  (hotfix === null ? '' : ' · ' + msg('Hotfix|Хотфикс|热修复|핫픽스') + ' ' + hotfix);
async function copySource(url) {
  try {
    await navigator.clipboard.writeText(url);
    copied.value = url;
  } catch {
    copied.value = '';
  }
}
</script>

<template>
  <section class="patch-archive">
    <h2>
      {{
        msg(
          'Changes found in official game data|Изменения в официальных данных игры|官方游戏数据中的变更|공식 게임 데이터에서 발견된 변경사항',
        )
      }}
    </h2>
    <div class="patch-version-range">
      <span
        ><small>{{ msg('Before|Было|变更前|이전') }}</small
        ><strong>{{ version(snapshot.from) }}</strong></span
      >
      <span class="patch-version-arrow" aria-hidden="true">→</span>
      <span
        ><small>{{ msg('After|Стало|变更后|이후') }}</small
        ><strong>{{ version(snapshot.to) }}</strong></span
      >
    </div>
    <p class="patch-source">
      {{
        msg(
          'Values compared between official build archives, not an editorial patch note or verification of combat formulas.|Значения сравнены между официальными архивами сборок. Это не редакционный патчноут и не проверка боевых формул.|数值对比来自官方构建档案，不是编辑补丁说明，也未验证战斗公式。|공식 빌드 보관본의 값을 비교했습니다. 편집 패치 노트나 전투 공식 검증은 아닙니다.',
        )
      }}
      {{
        snapshot.from.hotfix === null || snapshot.to.hotfix === null
          ? msg(
              'The archives do not identify a separate hotfix.|Архивы не указывают отдельный хотфикс.|档案未注明独立热修复版本。|보관본에는 별도의 핫픽스 버전이 표시되지 않습니다.',
            )
          : ''
      }}
    </p>
    <p v-if="snapshot.changes.length" class="patch-source">
      {{
        msg(
          'Stronger and weaker label individual data changes, not overall combat power.|«Усиление» и «ослабление» относятся к отдельным изменениям, а не к общей силе в бою.|增强与削弱仅指单项数据变更，不代表整体战斗强度。|강화와 약화는 개별 데이터 변경을 뜻하며 전체 전투력을 나타내지 않습니다.',
        )
      }}
    </p>
    <p v-if="notesPending" class="patch-source">
      {{
        msg(
          'There are no verified Wiki notes for this archive version yet.|Проверенного патчноута для этой версии архива пока нет.|维基暂未收录此档案版本的已核实补丁说明。|이 보관본 버전의 검증된 위키 패치 노트는 아직 없습니다.',
        )
      }}
    </p>
    <p v-if="snapshot.truncated" class="patch-source">
      {{ msg('Included in this comparison|В этой выборке|此比较包含|이 비교에 포함') }}
      {{ snapshot.changes.length }} / {{ snapshot.totalChanges }}.
    </p>
    <label v-if="snapshot.changes.length > 6" class="archive-query">
      <span>{{
        msg('Search data changes|Поиск по изменениям данных|搜索数据变更|데이터 변경 검색')
      }}</span>
      <input v-model="query" type="search" />
    </label>
    <div v-if="rows.length" class="patch-comparison-list">
      <article
        v-for="row in rows.slice(0, limit)"
        :key="[row.table, row.file, row.id, row.field].join('/')"
        class="patch-change archive-change"
        data-kind="files"
        :data-impact="row.impact"
      >
        <div class="patch-change-title">
          <h3>
            <EntryArt v-if="row.article" :entry="row.article" class="patch-entry-art" />
            <span v-else class="patch-entry-symbol" aria-hidden="true">◇</span>
            <button
              v-if="row.article"
              type="button"
              class="patch-term"
              :data-article-link="['archive', row.table, row.file, row.id, row.field].join('/')"
              @click="$emit('read', row.article)"
            >
              {{ row.name || msg(row.article.title) }}
            </button>
            <template v-else>{{ row.name || row.id }}</template>
          </h3>
          <span class="archive-badges">
            <span class="patch-badge">{{ msg(tables[row.table]) }}</span>
            <span class="archive-impact" :data-impact="row.impact">
              <span aria-hidden="true">{{
                { stronger: '↑', weaker: '↓', neutral: '–' }[row.impact]
              }}</span>
              {{ msg(patchArchiveImpactLabel[row.impact]) }}
            </span>
          </span>
        </div>
        <div class="patch-change-measure">
          <span>
            <CraftKeywords
              v-if="
                row.table === 'skills' &&
                row.file === 'skills.json' &&
                row.field === 'Effectiveness'
              "
              :text="row.field"
              exact
              @read="$emit('read', $event)"
            />
            <template v-else>{{ row.field }}</template>
          </span>
          <PatchValues :before="row.before" :after="row.after" />
        </div>
      </article>
    </div>
    <p v-else class="patch-source" role="status">
      {{
        snapshot.changes.length
          ? msg(
              'No matching fields.|Нет подходящих полей.|没有匹配字段。|일치하는 필드가 없습니다.',
            )
          : msg(
              'No comparable fields changed in the checked tables.|В проверенных таблицах сопоставимые поля не изменились.|已检查表格中可比较的字段未变化。|검사한 표에서 비교 가능한 필드의 변경이 없습니다.',
            )
      }}
    </p>
    <button v-if="rows.length > limit" type="button" class="archive-more" @click="limit += 12">
      {{ msg('Show more|Показать ещё|显示更多|더 보기') }} ({{ rows.length - limit }})
    </button>
    <details v-if="sources.length" class="archive-sources">
      <summary>{{ msg('Official files|Официальные файлы|官方文件|공식 파일') }}</summary>
      <template v-for="side in [snapshot.from, snapshot.to]" :key="side.build + ':' + side.hotfix">
        <p>{{ version(side) }}</p>
        <div v-for="file in sources" :key="file" class="archive-link">
          <code>{{ side.url + file }}</code>
          <button type="button" @click="copySource(side.url + file)">
            {{
              copied === side.url + file
                ? msg('Copied|Скопировано|已复制|복사됨')
                : msg('Copy URL|Копировать ссылку|复制链接|주소 복사')
            }}
          </button>
        </div>
      </template>
    </details>
  </section>
</template>

<style scoped src="./patchComparison.css"></style>
<style scoped>
.patch-archive {
  max-width: 860px;
  min-width: 0;
  margin-block: 0 16px;
  padding: 12px;
  border: 1px solid var(--wiki-border);
  border-radius: 7px;
  background: var(--wiki-surface);
}
.patch-archive h2 {
  margin: 0 0 8px;
  font-size: 15px;
}
.patch-source,
.archive-sources {
  color: #b0c7d5;
  font-size: 12px;
}
.archive-query {
  display: grid;
  gap: 5px;
  max-width: 420px;
  margin-block: 9px;
  font-size: 13px;
}
.archive-query input {
  min-width: 0;
  width: 100%;
  color: inherit;
  background: #12202b;
  border: 1px solid #48616e;
  border-radius: 5px;
  padding: 5px 8px;
}
.archive-change {
  --archive-impact: #aec2cf;
}
.archive-change[data-impact='stronger'] {
  --patch-new-value: #a7e4ca;
  --accent: #9ee2c1;
  --archive-impact: #9ee2c1;
}
.archive-change[data-impact='weaker'] {
  --patch-new-value: #ffadaa;
  --accent: #ffb7ab;
  --archive-impact: #ffb7ab;
}
.archive-badges {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
}
.archive-badges .patch-badge {
  color: #9dc5e5;
}
.archive-impact {
  padding: 2px 5px;
  color: var(--archive-impact);
  border: 1px solid currentColor;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 650;
}
.archive-change .patch-values strong {
  color: var(--archive-impact);
}
.archive-change .patch-values {
  white-space: normal;
  flex-wrap: wrap;
  overflow-wrap: anywhere;
}
.archive-change .patch-change-measure > span {
  min-width: 0;
  overflow-wrap: anywhere;
}
.archive-more,
.archive-link button {
  margin-block: 8px 0;
  border: 1px solid #48616e;
  background: #182b3a;
  color: #d7fff1;
  border-radius: 5px;
  padding: 4px 8px;
}
.archive-sources {
  margin-block: 8px 0;
}
.archive-sources summary {
  cursor: pointer;
}
.archive-link code {
  user-select: all;
  overflow-wrap: anywhere;
}
.archive-link button {
  margin-inline-start: 4px;
}
</style>
