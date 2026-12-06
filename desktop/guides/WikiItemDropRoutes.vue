<script setup>
import CraftKeywords from './CraftKeywords.vue';
import { translate } from './catalog.mjs';
import { locale } from '../locale';

defineProps({ entry: { type: Object, required: true } });
defineEmits(['read']);
const msg = (text) => translate(text, locale.value);
</script>

<template>
  <section class="drop-routes" aria-labelledby="drop-route-heading">
    <h2 id="drop-route-heading">{{ msg('How to obtain|Как получить|获取方式|획득 방법') }}</h2>
    <ul class="route-list" role="list">
      <li v-for="(route, index) in entry.dropRoutes" :key="index">
        <div class="route-main">
          <CraftKeywords :text="msg(route.label)" :current="entry" @read="$emit('read', $event)" />
          <strong v-if="route.chance" class="route-chance">{{ msg(route.chance) }}</strong>
        </div>
        <div v-if="route.conditions?.length" class="route-conditions">
          <span v-for="condition in route.conditions" :key="condition">{{ msg(condition) }}</span>
        </div>
        <small v-if="route.unit || route.note">{{ msg(route.unit || route.note) }}</small>
      </li>
    </ul>
    <small v-if="!entry.dropRoutes.some((route) => route.chance)">
      {{
        msg(
          'No verified fixed chance for these sources.|Для этих источников фиксированный шанс не подтверждён.',
        )
      }}
    </small>
    <details class="league-rules">
      <summary>{{ msg('Custom league rules|Правила частных лиг') }}</summary>
      <p>
        {{
          msg(
            'These are base game rules. Custom leagues can ban individual reds; banned items cannot drop.|Это базовые правила игры. В частных лигах могут быть запрещены отдельные красные предметы: они не выпадают.',
          )
        }}
      </p>
    </details>
  </section>
</template>

<style scoped>
.drop-routes {
  display: grid;
  gap: 8px;
  margin-block: 12px;
}
.drop-routes h2 {
  margin: 0;
  font-size: 15px;
}
.route-list {
  display: grid;
  gap: 6px;
  list-style: none;
  padding: 0;
  margin: 0;
}
.route-list li {
  display: grid;
  gap: 6px;
  padding: 9px 11px;
  background: #1d2e39;
  border: 1px solid #334b58;
  border-radius: 6px;
}
.route-main {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 5px 16px;
}
.route-chance {
  color: #e7c889;
  font-variant-numeric: tabular-nums;
}
.route-conditions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.route-conditions span {
  padding: 2px 6px;
  background: #29404a;
  border-radius: 4px;
  color: #d7e5ea;
  font-size: 12px;
}
.drop-routes small,
.league-rules {
  color: #b6c8cf;
}
.league-rules p {
  margin: 4px 0;
}
</style>
