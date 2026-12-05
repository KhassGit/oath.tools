import { onMounted, onUnmounted, ref } from 'vue';
import { listingAge } from './listingAge.mjs';
import { locale } from './locale';

export function useListingClock() {
  const now = ref(Date.now());
  let timer;
  function refresh() {
    if (!document.hidden) now.value = Date.now();
  }
  onMounted(() => {
    timer = setInterval(refresh, 30000);
    document.addEventListener('visibilitychange', refresh);
  });
  onUnmounted(() => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', refresh);
  });
  return now;
}

export function useListingAge() {
  const now = useListingClock();
  return (value) => listingAge(value, now.value, locale.value);
}
