<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import { t } from './locale';
import { topSections } from './sectionNavigation';
const props = defineProps({ active: { type: String, default: undefined } });
const emit = defineEmits(['navigate']);
const trigger = ref(null),
  menu = ref(null),
  open = ref(false),
  compact = ref(false);
const query = matchMedia('(max-width: 1000px)');
function resize() {
  compact.value = query.matches;
  close();
}
function close(restoreFocus = false) {
  if (menu.value?.matches(':popover-open')) menu.value.hidePopover();
  open.value = false;
  if (restoreFocus) trigger.value?.focus();
}
function toggle() {
  if (menu.value?.matches(':popover-open')) return close(true);
  const rect = trigger.value.getBoundingClientRect();
  menu.value.style.top = rect.bottom + 3 + 'px';
  menu.value.style.left = Math.max(4, Math.min(innerWidth - 180, rect.right - 176)) + 'px';
  menu.value.showPopover();
  open.value = true;
  (menu.value.querySelector('[aria-current=page]') || menu.value.querySelector('button'))?.focus();
}
function navigate(id) {
  close(true);
  if (id !== props.active) window.oath.usageAction();
  emit('navigate', id);
}
onMounted(() => {
  resize();
  query.addEventListener('change', resize);
});
onUnmounted(() => query.removeEventListener('change', resize));
</script>
<template>
  <nav class="section-nav" :aria-label="t('Разделы')">
    <button
      v-if="compact"
      ref="trigger"
      class="burger"
      :aria-label="t('Разделы')"
      :aria-expanded="open"
      @click="toggle"
    >
      ☰
    </button>
    <component
      :is="compact ? 'div' : 'span'"
      ref="menu"
      :class="compact ? 'nav-dropdown' : 'nav-inline'"
      :popover="compact ? 'auto' : undefined"
      @keydown.esc.stop.prevent="close(true)"
      @toggle="open = $event.newState === 'open'"
    >
      <button
        v-for="[id, label, , icon, topIcon] in topSections"
        :key="id"
        class="tab"
        :aria-current="id === active ? 'page' : undefined"
        :title="t(label)"
        :aria-label="t(label)"
        @click="navigate(id)"
      >
        <img v-if="topIcon || icon" :src="'./' + (topIcon || icon)" alt="" /><b
          v-else
          class="nav-star"
          aria-hidden="true"
          >★</b
        >
        <span>{{ t(label) }}</span>
      </button>
    </component>
  </nav>
</template>
<style scoped>
.section-nav {
  display: flex;
  align-items: center;
  margin-left: auto;
  gap: 2px;
  min-width: 0;
  overflow: visible;
  -webkit-app-region: drag;
}
.section-nav .tab {
  -webkit-app-region: no-drag;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex: none;
  white-space: nowrap;
  padding: 6px 9px;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  color: #c7d4df;
  cursor: pointer;
}
.tab img,
.nav-star {
  width: 16px;
  height: 16px;
  object-fit: contain;
}
.nav-star {
  color: #ffd28b;
  line-height: 16px;
  text-align: center;
}
.section-nav .tab:hover,
.section-nav .tab:focus-visible {
  background: #34495a;
}
#app .section-nav .tab[aria-current='page'] {
  color: #c4f6e5;
  background: #274642;
  border-color: #527b70;
  box-shadow: none;
}
#app .section-nav .tab:focus-visible {
  outline: 2px solid #a2e8ce;
  outline-offset: -3px;
}

.nav-inline {
  display: flex;
  align-items: center;
  gap: 2px;
}
.burger {
  min-width: 28px;
  height: 26px;
  -webkit-app-region: no-drag;
  cursor: pointer;
}
.nav-dropdown {
  position: fixed;
  inset: auto;
  margin: 0;
  padding: 4px;
  box-sizing: border-box;
  width: min(176px, calc(100vw - 8px));
  max-height: calc(100vh - 48px);
  overflow: auto;
  background: #1a2934;
  color: #dbe5ed;
  border: 1px solid #455e6e;
}
.nav-dropdown:popover-open {
  display: grid;
}
.nav-dropdown .tab {
  width: 100%;
  text-align: left;
}
@media (min-width: 1001px) and (max-width: 1590px) {
  .nav-inline .tab span {
    display: none;
  }
}
@media (max-width: 1000px) {
  #app .section-nav {
    order: 0;
    width: auto;
    flex: none;
    margin-left: auto;
  }
  .nav-dropdown .tab span {
    display: inline;
  }
}
</style>
