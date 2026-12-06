<script setup>
import { locale } from '../locale';
import { translate } from './catalog.mjs';

defineProps({
  before: { type: [String, Number, Boolean], required: true },
  after: { type: [String, Number, Boolean], required: true },
});
const msg = (line) => translate(line, locale.value);
</script>

<template>
  <span class="patch-values-readable">
    <span
      ><small>{{ msg('Before|Было|变更前|이전') }}</small> {{ before === '' ? '—' : before }}</span
    >
    <span aria-hidden="true">→</span>
    <strong
      ><small>{{ msg('After|Стало|变更后|이후') }}</small> {{ after === '' ? '—' : after }}</strong
    >
  </span>
</template>

<style scoped>
.patch-values-readable {
  display: inline-flex;
  gap: 4px 8px;
  flex-wrap: wrap;
  align-items: baseline;
  color: var(--patch-new-value, #e1edf0);
}
.patch-values-readable > span {
  color: #c5d5da;
}
.patch-values-readable small {
  font-size: 0.85em;
  font-weight: 400;
  color: #b6c8cf;
}
</style>
