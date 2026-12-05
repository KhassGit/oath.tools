<script setup>
import { computed, onMounted, ref } from 'vue';
import { leagueFile } from './leagueData';
import { locale, t } from './locale';
import {
  resolveLadderTreeSource,
  readLadderTree,
  readLadderAscendancy,
  treeVersion,
} from './ladderTreeSource.mjs';
const props = defineProps({
  build: { type: Object, default: undefined },
  archivedTree: { type: Object, default: null },
  savedOnBuild: { type: Number, default: null },
  heroClass: { type: String, default: undefined },
  icon: { type: Function, default: undefined },
});
const nodes = ref([]),
  failed = ref(false),
  query = ref(''),
  enlarged = ref(false);
const source = ref(null);
const branches = ref([]),
  branchFailed = ref(false);
const requestedPassive = computed(() => treeVersion(props.build.tree_version));
const requestedAscendancy = computed(() => treeVersion(props.build.ascendancy?.tree_version));
async function load() {
  failed.value = branchFailed.value = false;
  source.value = null;
  nodes.value = [];
  branches.value = [];
  if (props.archivedTree) {
    source.value = { build: props.archivedTree.saved_on_build, reference: false };
    nodes.value = props.archivedTree.nodes;
    // The historical capture stores exact ascendancy allocation IDs, not a live graph.
    branchFailed.value = Boolean(props.build.ascendancy?.nodes?.length);
    return;
  }
  let revision;
  try {
    revision = await resolveLadderTreeSource(props.savedOnBuild, leagueFile);
    source.value = revision;
  } catch {
    failed.value = true;
    return;
  }
  const main = readLadderTree(revision, requestedPassive.value, leagueFile)
    .then((result) => (nodes.value = result))
    .catch(() => (failed.value = true));
  const ascendancy = props.build.ascendancy?.nodes?.length
    ? readLadderAscendancy(revision, requestedAscendancy.value, props.heroClass, leagueFile)
        .then((result) => (branches.value = result))
        .catch(() => (branchFailed.value = true))
    : null;
  await Promise.all([main, ascendancy]);
}
const ascNodes = computed(() => {
  const ids = new Set(props.build.ascendancy?.nodes || []);
  return branches.value.filter(
    (n) => ids.has(n.Id) && ['Keystone', 'WarCrown', 'WardCrown', 'Notable'].includes(n.Kind),
  );
});
onMounted(load);
const active = computed(() => new Set(props.build.passive_nodes || []));
const byId = computed(() => new Map(nodes.value.map((n) => [n.Id, n])));
const path = computed(() => {
  const lines = [[], []];
  for (const n of nodes.value)
    for (const id of n.Links || []) {
      const to = byId.value.get(id);
      if (to && n.Id < id)
        lines[Number(active.value.has(n.Id) && active.value.has(id))].push(
          'M' + n.X + ' ' + n.Y + 'L' + to.X + ' ' + to.Y,
        );
    }
  return lines.map((a) => a.join(' '));
});
const bounds = computed(() => {
  if (!nodes.value.length) return '0 0 1 1';
  const x = nodes.value.map((n) => n.X),
    y = nodes.value.map((n) => n.Y),
    l = Math.min(...x) - 100,
    u = Math.min(...y) - 100;
  return [l, u, Math.max(...x) - l + 100, Math.max(...y) - u + 100].join(' ');
});
const picked = computed(() =>
  [...active.value].map((id) => byId.value.get(id) || { Id: id, Name: id.replaceAll('_', ' ') }),
);
const matches = (n) =>
  (n.Name + ' ' + n.Id).toLowerCase().includes(query.value.trim().toLowerCase());
</script>
<template>
  <section class="tree">
    <h2>
      {{ t('Пассивы') }} <small>{{ active.size }}</small>
    </h2>
    <p v-if="source?.reference" class="tree-source">
      {{
        locale === 'ru'
          ? `Справочное дерево сборки ${source.build}: версия игры при сохранении билда неизвестна.`
          : `Reference tree from game build ${source.build}: the build's saved game version is unknown.`
      }}
    </p>
    <p v-else-if="source" class="tree-source">
      {{
        locale === 'ru'
          ? `Дерево из архива сборки ${source.build}`
          : `Archived tree from game build ${source.build}`
      }}
    </p>
    <div class="layout" :class="{ enlarged }">
      <div v-if="nodes.length" class="map">
        <svg :viewBox="bounds" role="img" :aria-label="t('Пассивы')">
          <path
            v-for="(d, i) in path"
            :key="i"
            :d="d"
            fill="none"
            :stroke="i ? '#86dcc2' : '#42515c'"
            :stroke-width="i ? 22 : 9"
          />
          <circle
            v-for="n in nodes"
            :key="n.Id"
            :cx="n.X"
            :cy="n.Y"
            :r="active.has(n.Id) ? 30 : 15"
            :fill="active.has(n.Id) ? '#f2c573' : '#566573'"
          >
            <title>{{ n.Name }}</title>
          </circle></svg
        ><button :aria-expanded="enlarged" @click="enlarged = !enlarged">
          {{ enlarged ? '−' : '+' }} {{ locale === 'ru' ? 'Масштаб' : 'Map size' }}
        </button>
      </div>
      <div>
        <p v-if="failed">
          {{
            locale === 'ru' ? 'Подходящее дерево недоступно.' : 'Matching passive tree unavailable.'
          }}
          <button @click="load">{{ t('Повторить') }}</button>
        </p>
        <template v-if="build.ascendancy?.nodes?.length">
          <h3>
            {{ locale === 'ru' ? 'Восхождение' : 'Ascendancy' }}
            <small>{{ build.ascendancy.aspect }}</small>
          </h3>
          <p v-if="branchFailed">
            {{
              locale === 'ru'
                ? 'Подходящее дерево восхождения недоступно.'
                : 'Matching ascendancy unavailable.'
            }}
            <button v-if="!archivedTree" @click="load">{{ t('Повторить') }}</button>
          </p>
          <ul v-if="branchFailed || (failed && !source)">
            <li v-for="id in build.ascendancy.nodes" :key="id">{{ id }}</li>
          </ul>
          <div v-for="n in ascNodes" :key="n.Id" class="node-card asc">
            <i :style="icon('class', heroClass)" aria-hidden="true"></i>
            <div>
              <small>{{ n.Path || heroClass }}</small><strong>{{ n.Name }}</strong>
              <p v-if="n.Text">{{ n.Text }}</p>
              <p v-if="n.Price" class="tradeoff">{{ n.Price }}</p>
            </div>
          </div>
        </template>
        <template v-if="picked.some((n) => n.Kind === 'Keystone')">
          <h3>{{ locale === 'ru' ? 'Ключевые пассивы' : 'Keystones' }}</h3>
          <div
            v-for="n in picked.filter((n) => n.Kind === 'Keystone')"
            :key="n.Id"
            class="node-card"
          >
            <span class="diamond" aria-hidden="true">◆</span>
            <div>
              <strong>{{ n.Name }}</strong>
              <p>{{ n.Text }}</p>
              <p v-if="n.Price" class="tradeoff">{{ n.Price }}</p>
            </div>
          </div>
        </template>
        <details>
          <summary>
            {{ locale === 'ru' ? 'Все выбранные узлы' : 'All allocated nodes' }} · {{ active.size }}
          </summary>
          <input
            v-model="query"
            type="search"
            :placeholder="locale === 'ru' ? 'Найти узел' : 'Find a node'"
          />
          <ul>
            <li v-for="n in picked.filter(matches)" :key="n.Id">{{ n.Name }}</li>
          </ul>
        </details>
      </div>
    </div>
  </section>
</template>
<style scoped>
.tree-source {
  color: #a9bdca;
  font-size: 0.9em;
}
.layout {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 290px), 1fr));
  gap: 16px;
}
.layout.enlarged {
  grid-template-columns: 1fr;
}
.map {
  background: #101b23;
  border: 1px solid #374a57;
  border-radius: 8px;
  position: relative;
  align-self: start;
}
.map svg {
  width: 100%;
  display: block;
}
.map button {
  position: absolute;
  bottom: 6px;
  right: 6px;
}
.node-card {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  background: #1e303c;
  border: 1px solid #354b59;
  border-radius: 6px;
  padding: 10px;
  margin-bottom: 6px;
}
.node-card i,
.skill-row i {
  width: 24px;
  height: 24px;
  flex: none;
  display: inline-block;
}
.node-card small,
.node-card strong {
  display: block;
}
.node-card small {
  color: #9bcbbf;
}
.node-card p {
  margin: 3px 0 0;
}
.node-card .tradeoff,
.diamond {
  color: #eabd80;
}
.damage {
  margin-bottom: 16px;
}
.skill-row {
  display: grid;
  grid-template-columns: 24px minmax(80px, 1fr) minmax(60px, 2fr) minmax(55px, auto);
  align-items: center;
  gap: 10px;
  margin: 6px 0;
}
.skill-row meter {
  width: 100%;
}
.skill-row b {
  text-align: right;
  color: #a8e0cd;
}
.tree h3 {
  font-size: 14px;
  color: #dfc59a;
}
.tree ul {
  max-height: 230px;
  overflow: auto;
  columns: 2;
}
.tree input {
  margin-top: 8px;
}
</style>
