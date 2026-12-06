<script setup>
import { localTime } from './localTime.mjs';
import { computed, watch, ref } from 'vue';
import { leagueIndex, leagueMeta, selectedLeague } from './leagueData';
import { locale } from './locale';
import EntryArt from './guides/EntryArt.vue';
import { gameEntries } from './guides/gameIndex';
const props = defineProps({
  skill: { type: String, default: undefined },
  support: { type: String, default: undefined },
  unique: { type: String, default: undefined },
});
defineEmits(['builds', 'read']);
const meta = ref(null),
  index = ref(null),
  failure = ref(false);
const ru = computed(() => locale.value === 'ru');
const gems = new Map(
  gameEntries.filter((x) => x.category === 'gems').map((x) => [x.group + '/' + x.id, x]),
);
const loading = ref(false);
const retry = ref(0);
watch(
  [() => Boolean(props.unique), retry],
  async ([forUnique], _, onCleanup) => {
    let current = true;
    onCleanup(() => {
      current = false;
    });
    failure.value = false;
    loading.value = true;
    try {
      const data = await (forUnique ? leagueIndex() : leagueMeta());
      if (current) (forUnique ? index : meta).value = data;
    } catch {
      if (current) failure.value = true;
    } finally {
      if (current) loading.value = false;
    }
  },
  { immediate: true },
);
const pairs = computed(() =>
  (meta.value?.supports || [])
    .filter((r) => (props.skill ? r.skill === props.skill : r.support === props.support))
    .filter((r) => r.skill !== 'hidden' && r.support !== 'hidden')
    .sort((a, b) => b.heroes - a.heroes),
);
const skillUsers = computed(() => meta.value?.skills?.find((s) => s.id === props.skill)?.heroes);
const share = (n) =>
  new Intl.NumberFormat(locale.value, { style: 'percent', maximumFractionDigits: 1 }).format(
    n / skillUsers.value,
  );
const wearers = computed(
  () => index.value?.heroes?.filter((h) => h.worn?.includes(props.unique)) || [],
);
const top = computed(() => {
  const counts = new Map();
  for (const h of wearers.value)
    if (h.main_skill && h.main_skill !== 'hidden')
      counts.set(h.main_skill, (counts.get(h.main_skill) || 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5);
});
const other = (r) =>
  props.skill ? gems.get('support/' + r.support) : gems.get('active/' + r.skill);
</script>
<template>
  <section class="usage">
    <h3>
      {{
        unique
          ? ru
            ? 'В опубликованных билдах'
            : 'Published builds'
          : ru
            ? 'Связки в ладдере'
            : 'Ladder gem links'
      }}
    </h3>
    <template v-if="unique && index">
      <div class="wearer-meta">
        <b :title="ru ? 'Совпадения / загруженные билды' : 'Matches / indexed builds'">
          {{ wearers.length }} / {{ index.covered }}
        </b>
        <span>{{ selectedLeague.name }}</span>
        <time :datetime="index.time" :title="index.time">{{ localTime(index.time, locale) }}</time>
      </div>
      <div v-if="top.length" class="wearer-skills">
        <button
          v-for="[id, n] in top"
          :key="id"
          type="button"
          @click="$emit('builds', { skill: id, unique })"
        >
          <EntryArt v-if="gems.has('active/' + id)" :entry="gems.get('active/' + id)" />
          <span>{{ gems.get('active/' + id)?.name || id }}</span>
          <b class="wearer-count">{{ n }}</b>
          <span aria-hidden="true">→</span>
        </button>
      </div>
    </template>
    <template v-else-if="!unique && meta">
      <small
        >{{ selectedLeague.name }} · {{ meta.window_days }} {{ ru ? 'дн.' : 'days' }} ·
        {{ localTime(meta.generated_at, locale) }}</small
      >
      <p v-if="!pairs.length">
        {{ ru ? 'В этом снимке связок нет.' : 'No links in this snapshot.' }}
      </p>
      <div v-for="r in pairs" :key="r.skill + r.support" class="pair">
        <button :disabled="!other(r)" @click="other(r) && $emit('read', other(r))">
          <EntryArt v-if="other(r)" :entry="other(r)" />{{
            other(r)?.name || (skill ? r.support : r.skill)
          }}</button
        ><button @click="$emit('builds', { skill: r.skill, support: r.support })">
          <b v-if="skillUsers && r.heroes <= skillUsers" :title="r.heroes + ' / ' + skillUsers">{{
            share(r.heroes)
          }}</b>
          {{ r.heroes }} · {{ ru ? 'Билды' : 'Builds' }} →
        </button>
      </div>
    </template>
    <button v-if="failure" @click="retry++">
      {{ ru ? 'Повторить загрузку' : 'Retry loading' }}</button><small v-else-if="loading">{{
      ru ? 'Загрузка…' : 'Loading…'
    }}</small>
    <small v-else-if="unique ? !index : !meta">{{
      ru ? 'Для этой лиги нет снимка билдов.' : 'No build snapshot is available for this league.'
    }}</small>
  </section>
</template>
<style scoped>
.usage {
  margin: 12px 0;
}
.usage h3 {
  margin: 0 0 6px;
}
.usage button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  color: #a8e1d1;
  background: #21323e;
  border-radius: 4px;
}
.usage .entry-art {
  height: 20px;
  width: 20px;
}
.pair {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin-top: 4px;
}
.wearer-meta,
.wearer-skills {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 8px;
}
.wearer-meta {
  color: #afc2cc;
  font-size: 0.9em;
}
.wearer-meta b,
.wearer-count {
  padding: 1px 5px;
  border-radius: 4px;
  background: #2b414c;
  color: #cdeae7;
  font-variant-numeric: tabular-nums;
}
.wearer-meta time {
  color: #9db4c2;
}
.wearer-skills {
  margin-top: 6px;
}
.wearer-skills button {
  min-width: 0;
  margin: 0;
  border: 1px solid #3c5664;
}
.wearer-skills button span {
  overflow-wrap: anywhere;
}
.wearer-skills button:hover,
.wearer-skills button:focus-visible {
  border-color: #82b8af;
}
.usage small {
  color: #aec2cf;
}
</style>
