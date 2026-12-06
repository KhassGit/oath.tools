<script setup>
import { computed, ref } from 'vue';
import { locale } from '../locale';
import { translate } from './catalog.mjs';
import catalog from './dropCatalog.json';
import bosses from './bossLocations.json';
import { levelDrops } from './levelDrops.mjs';
import WikiTable from './WikiTable.vue';
defineEmits(['open']);
const rl = ref(120);
const rt = ref(0);
const msg = (s) => translate(s, locale.value);
const headers = computed(() =>
  [
    'Drop|Дроп|掉落|드롭',
    'RL',
    'RT',
    'ilvl',
    'Encounter|Источник|遭遇|인카운터',
    'Location|Локация|地点|장소',
    'Condition|Условие|条件|조건',
  ].map(msg),
);
function encounter(key) {
  const alias = key.replaceAll('_', ' ');
  return (
    Object.keys(bosses).find((name) => bosses[name].alias?.toLowerCase() === alias) ||
    { Core: 'The Core', RivenGuardian: 'Riven Guardian', RivenLord: 'Riven Lord' }[key] ||
    key
  );
}
const next = computed(() => {
  const levels = new Set([120]);
  const tiers = new Set();
  for (const item of catalog) {
    for (const rule of item.rates) {
      if (rule.file !== 'Items/chase_sources113.json') continue;
      if (rule.minRL) levels.add(rule.minRL);
      if (rule.minRT) {
        levels.add(200);
        tiers.add(rule.minRT);
      }
    }
  }
  if (!Number.isInteger(rl.value) || rl.value < 1 || rl.value > 200) return '';
  const nextRL = Math.min(...[...levels].filter((n) => n > rl.value));
  if (Number.isFinite(nextRL)) return 'RL ' + nextRL;
  if (rl.value !== 200 || !Number.isInteger(rt.value) || rt.value < 0) return '';
  const nextRT = Math.min(...[...tiers].filter((n) => n > rt.value));
  return Number.isFinite(nextRT) ? 'RT ' + nextRT : '';
});
const rows = computed(() => {
  const valid =
    Number.isInteger(rl.value) &&
    rl.value >= 1 &&
    rl.value <= 200 &&
    (rl.value < 200 || (Number.isInteger(rt.value) && rt.value >= 0));
  if (!valid) return [];
  const found = levelDrops(catalog, rl.value, rl.value === 200 ? rt.value : 0).map(
    ({ item, rate }) => {
      const source = encounter(rate.source);
      return [
        item.name,
        rate.minRL || '—',
        rate.minRT || '—',
        '—',
        source,
        rate.land || bosses[source]?.land || '—',
        rate.siege ? 'The Siege' : '—',
        'unique-' + item.id,
      ];
    },
  );
  if (rl.value >= 120)
    found.unshift([
      msg('Riven T0 modifier|Модификатор Riven T0|Riven T0 词缀|Riven T0 속성'),
      120,
      '—',
      84,
      msg('Dropped gear|Выпавшая экипировка|掉落装备|드롭 장비'),
      '—',
      msg('Eligible T1 modifier|Подходящий мод T1|符合条件的 T1 词缀|승급 가능한 T1 속성'),
      'riven-t0-drops',
    ]);
  return found;
});
</script>
<template>
  <section>
    <p>
      {{
        msg(
          'Level thresholds for Riven T0 gear and named chase drops. Each row also requires its listed encounter and conditions.|Пороги уровней для Riven T0 и целевых уников. Для каждой строки также нужны указанные источник и условия.|Riven T0 与指定专属掉落的等级门槛。还须满足该行的遭遇和条件。|Riven T0와 지정 드롭의 레벨 기준입니다. 각 행의 인카운터와 조건도 충족해야 합니다.',
        )
      }}
    </p>
    <div class="wiki-fields">
      <label>Rupture Level (RL)<input v-model.number="rl" type="number" min="1" max="200" /></label
      ><label
        >Riven Tier (RT)<input v-model.number="rt" type="number" min="0" :disabled="rl !== 200"
      /></label>
    </div>
    <p v-if="next">{{ msg('Next threshold|Следующий порог|下一门槛|다음 기준') }} · {{ next }}</p>
    <div class="level-results">
      <WikiTable :headers="headers" :rows="rows" :cell="(row, i) => row[i]"
        ><template #default="{ rows: sorted }"
          ><tr v-for="row in sorted" :key="JSON.stringify(row)">
            <td>
              <button type="button" @click="$emit('open', row[7])">{{ row[0] }}</button>
            </td>
            <td v-for="i in 6" :key="i">{{ row[i] }}</td>
          </tr></template
        ></WikiTable
      >
    </div>
  </section>
</template>
<style scoped>
.level-results {
  overflow-x: auto;
}
</style>
