<script setup>
import { computed } from 'vue';
import { locale } from './locale';

const props = defineProps({
  rows: { type: Array, required: true },
  nameFor: { type: Function, required: true },
  artFor: { type: Function, required: true },
});
const names = {
  Physical: ['Physical', 'Физический', '物理', '물리'],
  Fire: ['Fire', 'Огонь', '火焰', '화염'],
  Cold: ['Cold', 'Холод', '冰冷', '냉기'],
  Lightning: ['Lightning', 'Молния', '闪电', '번개'],
  Poison: ['Poison', 'Яд', '毒素', '독'],
  Chaos: ['Chaos', 'Хаос', '混沌', '혼돈'],
};
const local = (...values) => values[{ ru: 1, zh: 2, ko: 3 }[locale.value] || 0];
const number = computed(
  () =>
    new Intl.NumberFormat(locale.value, {
      notation: 'compact',
      maximumFractionDigits: 2,
    }),
);
const percent = computed(
  () =>
    new Intl.NumberFormat(locale.value, {
      style: 'percent',
      maximumFractionDigits: 1,
    }),
);
const ratioLabel = (ratio) => {
  if (ratio < 0.001) return '<' + percent.value.format(0.001);
  if (ratio > 0.999 && ratio < 1) return '>' + percent.value.format(0.999);
  return percent.value.format(ratio);
};
const composition = (row) =>
  row.parts.map((part) => local(...names[part.type]) + ' ' + ratioLabel(part.ratio)).join(' · ');
</script>

<template>
  <section class="mix">
    <h3>
      {{
        local(
          'Simulated DPS by skill',
          'Расчётный DPS по умениям',
          '各技能模拟 DPS',
          '스킬별 모의 DPS',
        )
      }}
    </h3>
    <small>{{
      local(
        'Builder estimate, not measured in combat',
        'Оценка Builder, не замер в бою',
        '构筑器估算，非实战测量',
        '빌더 추정치, 실전 측정 아님',
      )
    }}</small>
    <div v-for="row in props.rows" :key="row.id" class="row">
      <div class="heading">
        <i :style="props.artFor(row.id)" aria-hidden="true"></i>
        <span>{{ props.nameFor(row.id) }}</span>
        <b :title="row.dps.toLocaleString(locale)">{{ number.format(row.dps) }}</b>
      </div>
      <div class="track" :title="composition(row) || undefined" aria-hidden="true">
        <div class="fill" :style="{ width: (row.dps / props.rows[0].dps) * 100 + '%' }">
          <span
            v-for="part in row.parts"
            :key="part.type"
            :data-type="part.type"
            :style="{ width: part.ratio * 100 + '%' }"
          ></span>
        </div>
      </div>
      <div v-if="row.parts.length" class="key">
        <span v-for="part in row.parts" :key="part.type" :data-type="part.type">
          {{ local(...names[part.type]) }} {{ ratioLabel(part.ratio) }}
        </span>
      </div>
      <small v-else>{{
        local(
          'No type breakdown',
          'Нет разбивки по типам',
          '没有伤害类型明细',
          '피해 유형 정보 없음',
        )
      }}</small>
    </div>
  </section>
</template>

<style scoped>
.mix {
  margin-top: 16px;
}
.mix h3 {
  margin-bottom: 4px;
}
.row {
  margin-top: 9px;
}
.heading {
  display: grid;
  grid-template-columns: 19px minmax(0, 1fr) auto;
  align-items: center;
  gap: 5px;
}
.heading i {
  height: 19px;
  background-size: contain;
  background-repeat: no-repeat;
}
.track {
  height: 4px;
  margin: 4px 0;
  overflow: hidden;
  border-radius: 2px;
  background: #283945;
}
.fill {
  display: flex;
  height: 100%;
  background: #78909c;
}
.fill span {
  background: var(--damage-color);
}
[data-type='Physical'] {
  --damage-color: #d3b39b;
}
[data-type='Fire'] {
  --damage-color: #fa947b;
}
[data-type='Cold'] {
  --damage-color: #89d3ff;
}
[data-type='Lightning'] {
  --damage-color: #f0da7c;
}
[data-type='Poison'] {
  --damage-color: #9cdb7a;
}
[data-type='Chaos'] {
  --damage-color: #d1a6ff;
}
.key {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 9px;
  font-size: 11px;
}
.key span::before {
  display: inline-block;
  width: 0.5em;
  height: 0.5em;
  margin-inline-end: 0.33em;
  border-radius: 50%;
  background: var(--damage-color);
  content: '';
}
</style>
