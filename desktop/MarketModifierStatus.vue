<script setup>
import { locale } from './locale';
import { translate } from './guides/catalog.mjs';
defineProps({ preview: { type: Object, required: true } });
const msg = (line) => translate(line, locale.value);
</script>

<template>
  <div v-if="preview.missing" class="modifier-status">
    <p>
      {{
        msg(
          'Some listing modifiers could not be decoded.|Часть модификаторов лота пока не распознана.|部分挂单词缀无法解析。|일부 매물 속성을 해석할 수 없습니다.',
        )
      }}
    </p>
    <template v-if="preview.ranges.length">
      <strong>{{
        msg(
          'Wiki reference, not this listing’s rolls|Справка Wiki, не роллы этого лота|Wiki 参考，并非此挂单数值|Wiki 참고 범위이며 이 매물의 수치가 아닙니다',
        )
      }}</strong>
      <ul>
        <li v-for="(line, index) in preview.ranges" :key="index">{{ line }}</li>
      </ul>
    </template>
  </div>
</template>

<style scoped>
.modifier-status {
  margin-top: 6px;
  padding: 6px 8px;
  border-left: 2px solid #bf9c67;
  color: #d3c4a8;
  font-size: 0.9em;
}
.modifier-status p {
  margin: 0 0 4px;
}
.modifier-status ul {
  margin: 3px 0 0;
  padding-inline-start: 16px;
}
</style>
