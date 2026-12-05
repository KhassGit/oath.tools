<script setup>
import { ref } from 'vue';
import { t } from '../locale';

defineEmits(['close']);
const props = defineProps({ scan: { type: Object, required: true } });
const includeExport = ref(false);
const busy = ref(false);
const status = ref('');
async function submit() {
  if (busy.value || status.value === 'sent') return;
  busy.value = true;
  status.value = '';
  try {
    await window.oath.reportScan({ key: props.scan.key, includeExport: includeExport.value });
    status.value = 'sent';
  } catch {
    status.value = 'failed';
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <section class="scan-report" @keydown.esc.stop="$emit('close')">
    <header>
      <strong>{{ t('Scan report') }}</strong>
      <button type="button" aria-label="Close" @click="$emit('close')">×</button>
    </header>
    <form @submit.prevent="submit">
      <small>{{ t('Send the failure reason and tool version to the oath.tools team.') }}</small>
      <details v-if="scan.itemExport && status !== 'sent'">
        <summary>{{ t('Preview game item export') }}</summary>
        <pre>{{ scan.itemExport }}</pre>
      </details>
      <label v-if="scan.itemExport && status !== 'sent'" class="attach-export">
        <input v-model="includeExport" type="checkbox" :disabled="busy" />
        {{ t('Attach this item export privately') }}
      </label>
      <button v-if="status !== 'sent'" class="ui-primary" :disabled="busy">
        {{ t(busy ? 'Sending report…' : 'Send report') }}
      </button>
      <small v-if="status" role="status">{{
        t(status === 'sent' ? 'Report received.' : 'Report not sent. Try again.')
      }}</small>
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
form {
  display: grid;
  gap: 6px;
  margin-top: 6px;
}
.attach-export {
  display: flex;
  gap: 6px;
  align-items: flex-start;
}
pre {
  max-height: 120px;
  margin: 4px 0;
  white-space: pre-wrap;
  overflow: auto;
  overflow-wrap: anywhere;
}
form button {
  justify-self: start;
}
</style>
