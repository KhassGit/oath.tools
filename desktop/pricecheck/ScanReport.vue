<script setup>
import { ref } from 'vue';
import { scanIssueDraft } from './scanDiagnostics.mjs';
import { t } from '../locale';
defineEmits(['close']);
const props = defineProps({ scan: { type: Object, default: undefined } });
const expected = ref(''),
  busy = ref(false),
  error = ref(false);
async function submit() {
  if ((!expected.value.trim() && !props.scan.diagnostics) || busy.value) return;
  busy.value = true;
  error.value = false;
  try {
    await window.oath.reportScan(scanIssueDraft(props.scan, expected.value));
  } catch {
    error.value = true;
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <section class="scan-report" @keydown.esc.stop="$emit('close')">
    <header>
      <strong>{{ t('Ошибка распознавания?') }}</strong><button
        type="button"
        :aria-label="t('Закрыть')"
        @click="$emit('close')"
      >
        ×
      </button>
    </header>
    <form @submit.prevent="submit">
      <label
        >{{ t('Какой предмет или мод должен был определиться?')
        }}<input v-model="expected" maxlength="240"
      /></label>
      <button class="ui-primary" :disabled="(!expected.trim() && !scan.diagnostics) || busy">
        {{ t('Открыть черновик GitHub') }}
      </button>
      <small v-if="error">{{ t('Не удалось открыть отчёт. Попробуй ещё раз.') }}</small>
    </form>
  </section>
</template>
<style scoped>
.scan-report {
  align-self: flex-end;
  flex: none;
  width: min(360px, calc(100% - 20px));
  margin: 0 10px 6px;
  padding: 10px 12px;
  background: #1b2935;
  border: 1px solid #435866;
  border-top: 2px solid #90cdbb;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
header button {
  padding: 0 6px;
}
input {
  width: 100%;
  padding: 5px 8px;
  background: #121d26;
  border: 1px solid #496171;
}
form,
label {
  display: grid;
  gap: 6px;
  margin-top: 6px;
}
form button {
  justify-self: start;
}
</style>
