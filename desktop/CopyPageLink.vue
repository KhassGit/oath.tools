<script setup>
import { computed, onUnmounted, ref } from 'vue';
import { locale } from './locale';

const props = defineProps({ route: { type: Object, required: true } });
const status = ref('');
let timer;
const labels = {
  copy: ['Copy page link', 'Копировать ссылку', '复制页面链接', '페이지 링크 복사'],
  done: ['Link copied', 'Ссылка скопирована', '链接已复制', '링크를 복사했습니다'],
  error: [
    'Could not copy link',
    'Не удалось скопировать ссылку',
    '无法复制链接',
    '링크를 복사하지 못했습니다',
  ],
};
const caption = computed(
  () =>
    labels[status.value || 'copy'][['en', 'ru', 'zh', 'ko'].indexOf(locale.value)] ||
    labels.copy[0],
);
async function copy() {
  clearTimeout(timer);
  try {
    status.value = (await window.oath.copyPageLink({ ...props.route })) ? 'done' : 'error';
  } catch {
    status.value = 'error';
  }
  timer = setTimeout(() => (status.value = ''), 2000);
}
onUnmounted(() => clearTimeout(timer));
</script>

<template>
  <button class="copy-page-link" type="button" :title="caption" :aria-label="caption" @click="copy">
    <span v-if="status" aria-hidden="true">{{ status === 'done' ? '✓' : '!' }}</span>
    <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
      <path
        d="M10 13.5l4-4m-6 7-1 1a3 3 0 1 1-4-4l4-4a3 3 0 0 1 4 0m2-2 1-1a3 3 0 1 1 4 4l-4 4a3 3 0 0 1-4 0"
        stroke-linecap="round"
        stroke-width="1.7"
      />
    </svg>
  </button>
</template>

<style scoped>
.copy-page-link {
  display: inline-grid;
  flex: none;
  width: 28px;
  height: 28px;
  place-items: center;
  padding: 0;
  color: #b7d6df;
}
.copy-page-link svg {
  width: 18px;
  height: 18px;
}
.copy-page-link:focus-visible {
  outline: 2px solid #a6ddcc;
  outline-offset: 1px;
}
</style>
