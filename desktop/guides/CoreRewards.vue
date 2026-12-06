<script setup>
import WikiTable from './WikiTable.vue';
import { computed, ref } from 'vue';
import { locale } from '../locale';
import rules from './bossRewardsData.mjs';
import {
  coreEstimateCaveat,
  coreJackpotChance,
  coreJackpotSourceNote,
  coreRoll,
  STANDARD_CORE_LAND,
} from './coreRoll.mjs';
const slots = ref(0);
const rl = ref(200);
const depth = ref(200);
const level = ref(84);
const land = ref(STANDARD_CORE_LAND);
const ru = computed(() => locale.value === 'ru');
const rows = computed(() =>
  [rl.value, depth.value, level.value].every((v) => Number.isInteger(v) && v > 0) &&
  depth.value >= rl.value
    ? coreRoll({
        slots: slots.value,
        rl: rl.value,
        depth: depth.value,
        level: level.value,
        land: land.value,
      })
    : null,
);
const band = computed(() => rows.value?.find((row) => row.id === 'deep_forged_band'));
const pct = (n) => n.toLocaleString(locale.value, { style: 'percent', maximumFractionDigits: 6 });
const branches = computed(() => ({
  jackpot: 'Jackpot',
  primal: 'Primal',
  deep: 'Deep Forged',
  land: ru.value ? 'Зона' : 'Zone',
  chase: 'Chase',
}));
const tableRows = computed(() =>
  rows.value?.map((row) => ({
    ...row,
    rolls: Object.entries(row.parts)
      .map(([key, chance]) => branches.value[key] + ' ' + pct(chance))
      .join(' · '),
    perKill: pct(row.chance),
  })),
);
</script>
<template>
  <section class="core-rewards">
    <h3>{{ ru ? 'Уники за одно убийство Ядра' : 'Uniques per Core kill' }}</h3>
    <p>
      {{
        ru
          ? 'Личная награда за убийство стража: шанс получить хотя бы один экземпляр из специальных бросков Ядра. Обычная экипировка стража, расходники и дроп остальных монстров карты считаются отдельно.'
          : 'Personal guardian payout: chance of at least one copy from the dedicated Core rolls. Ordinary guardian gear, consumables and other monsters on the map are outside this table.'
      }}
    </p>
    <p>
      {{
        ru
          ? 'Именные и мировые уники делят категорию Signature / World поровну. Число доступных предметов'
          : 'Signature and world uniques share this category equally. Eligible items'
      }}
      · {{ rules.pools.signature_red.length }}
    </p>
    <div class="wiki-fields">
      <label
        >RL <input v-model.number="rl" type="number" min="1" @change="depth = Math.max(depth, rl)"
      /></label>
      <label
        >{{ ru ? 'Эффективный RL для глубины' : 'Effective RL for depth' }}
        <input v-model.number="depth" type="number" :min="rl"
      /></label>
      <label>ilvl <input v-model.number="level" type="number" min="1" /></label>
      <label
        >{{ ru ? 'Целые печати' : 'Intact slots' }}
        <select v-model.number="slots">
          <option v-for="i in 7" :key="i" :value="i - 1">{{ i - 1 }}</option>
        </select></label
      >
      <label
        >{{ ru ? 'Зона' : 'Zone' }}
        <select v-model="land">
          <option :value="STANDARD_CORE_LAND">{{ ru ? 'Обычное Ядро' : 'Standard Core' }}</option>
          <option value="sundered_sky">Sundered Sky</option>
          <option value="sigil_unmade">Sigil Unmade</option>
        </select></label
      >
    </div>
    <p role="note">
      {{ ru ? coreEstimateCaveat.ru : coreEstimateCaveat.en }}
      {{ ru ? coreJackpotSourceNote.ru : coreJackpotSourceNote.en }}
    </p>
    <p role="status">
      {{ ru ? 'Шанс джекпота Ядра' : 'Core jackpot chance' }} ·
      <strong>{{ pct(coreJackpotChance(slots)) }}</strong>
    </p>
    <p v-if="band">
      {{
        ru
          ? `Deep-Forged Band при выбранных условиях: отдельный бросок — ${pct(band.parts.deep)}, через джекпот — ${pct(band.parts.jackpot)}. Шанс получить хотя бы одно кольцо за бой — ${pct(band.chance)}.`
          : `Deep-Forged Band with these settings: ${pct(band.parts.deep)} from its separate roll and ${pct(band.parts.jackpot)} from the jackpot. Chance of at least one ring per kill: ${pct(band.chance)}.`
      }}
    </p>
    <WikiTable
      v-show="tableRows"
      v-slot="{ rows: sortedRows }"
      :rows="tableRows ?? []"
      :headers="[ru ? 'Предмет' : 'Item', ru ? 'Броски' : 'Rolls', ru ? 'За убийство' : 'Per kill']"
      :cell="(row, i) => row[['name', 'rolls', 'chance'][i]]"
    >
      <tr v-for="r in sortedRows" :key="r.id">
        <td>
          {{ r.name
          }}<small v-if="r.id.startsWith('u200_hands_of_the_gemwright_')">{{
            r.id.slice('u200_hands_of_the_gemwright_'.length).replaceAll('_', ' ')
          }}</small>
        </td>
        <td>{{ r.rolls }}</td>
        <td>{{ r.perKill }}</td>
      </tr>
    </WikiTable>
    <p v-if="!tableRows">
      {{
        ru
          ? 'Проверьте уровни. Эффективный RL должен быть не ниже RL карты.'
          : 'Check the levels. Effective RL must be at least the map RL.'
      }}
    </p>
  </section>
</template>
<style scoped>
small {
  display: block;
  opacity: 0.8;
}
th,
td {
  text-align: start;
  padding: 0.4rem 0.6rem;
}
</style>
