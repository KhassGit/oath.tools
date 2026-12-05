<script setup>
defineOptions({ name: 'AppSettings' });
import { version } from './package.json';
import { message } from './locale';
defineProps({ updateState: { type: Object, default: undefined } });
import WindowGlyph from './WindowGlyph.vue';
import { ref, useId, watch } from 'vue';
import { locale, languages, t } from './locale';
const open = ref(false),
  editing = ref(''),
  keys = ref({}),
  error = ref('');
const windowControl = (action) => window.oath.control(action);
const windowGit = () => window.oath.control('github');
const reportBug = () => window.oath.control('issues');
const usage = ref(false);
const historySync = ref({});
const pinMain = ref(false);
const loginStartup = ref({ available: false, checked: false, failed: false });
const changingStartup = ref(false);
async function readStartup(enabled) {
  changingStartup.value = true;
  try {
    loginStartup.value = (await window.oath.loginStartup?.(enabled)) ?? loginStartup.value;
  } catch {
    loginStartup.value = { ...loginStartup.value, failed: true };
  } finally {
    changingStartup.value = false;
  }
}
async function changeStartup(event) {
  const checkbox = event.target;
  const desired = checkbox.checked;
  checkbox.checked = loginStartup.value.checked;
  if (changingStartup.value) return;
  await readStartup(desired);
}
async function changePin(event) {
  pinMain.value = await window.oath.mainWindowOnTop(event.target.checked);
}
async function changeUsage(event) {
  usage.value = await window.oath.usageSetting(event.target.checked);
}
const labels = {
  capture: 'Проверить предмет',
  overlay: 'Открыть прайсчек',
  trade: 'Поиск предметов',
  home: 'Главная',
  market: 'Рынок',
  guides: 'Вики',
  ladder: 'Ладдер',
  hud: 'HUD',
  hudSettings: 'Настройки HUD',
};
const bindingId = useId();
const trigger = ref(null);
const panelPosition = ref({});
function positionPanel() {
  const box = trigger.value.getBoundingClientRect();
  const top = box.bottom + 4;
  const width = Math.min(352, window.innerWidth - 16);
  panelPosition.value = {
    top: top + 'px',
    left: Math.max(8, Math.min(box.right - width, window.innerWidth - width - 8)) + 'px',
    maxHeight: Math.max(0, window.innerHeight - top - 8) + 'px',
  };
}
watch(open, (visible, _, cleanup) => {
  if (!visible) return;
  positionPanel();
  window.addEventListener('resize', positionPanel);
  cleanup(() => window.removeEventListener('resize', positionPanel));
});
function closeFromKeyboard(event) {
  if (!open.value) return;
  event.stopPropagation();
  open.value = false;
  trigger.value.focus();
}
async function toggle() {
  open.value = !open.value;
  editing.value = '';
  error.value = '';
  if (open.value) {
    if (!changingStartup.value) void readStartup();
    pinMain.value = await window.oath.mainWindowOnTop();
    keys.value = await window.oath.bindings();
    usage.value = await window.oath.usageSetting();
    historySync.value = await window.oath.historySyncStatus();
  }
}
async function save(action, key, removeButton) {
  const result = await window.oath.bindings({ action, key });
  if (result.error) {
    error.value = t('Сочетание занято');
    return;
  }
  if (removeButton && document.activeElement === removeButton) {
    document.getElementById(`${bindingId}-${action}-key`)?.focus();
  }
  keys.value = result;
  editing.value = '';
  error.value = '';
}
function record(e, action) {
  if (editing.value !== action) return;
  if (e.key === 'Tab') return;
  e.preventDefault();
  e.stopPropagation();
  if (e.key === 'Escape') {
    error.value = '';
    editing.value = '';
    return;
  }
  const key = e.code.replace(/^Key|^Digit/g, '');
  if (
    e.metaKey ||
    !/^(?:[A-Z0-9]|F(?:[1-9]|1[0-9]|2[0-4]))$/.test(key) ||
    !(e.ctrlKey || e.altKey || e.shiftKey || /^F\d+$/.test(key))
  ) {
    if (!['Control', 'Alt', 'Shift'].includes(e.key))
      error.value = t('Нажмите F1–F24 или букву/цифру с Ctrl, Alt или Shift.');
    return;
  }
  save(
    action,
    [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', key].filter(Boolean).join('+'),
  );
}
</script>
<template>
  <div
    class="settings"
    @keydown.esc="closeFromKeyboard"
    @focusout="
      (e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) open = false;
      }
    "
  >
    <button
      ref="trigger"
      :aria-label="t('Настройки')"
      :title="t('Настройки')"
      :aria-expanded="open"
      @click="toggle"
    >
      <WindowGlyph />
    </button>
    <div v-if="open" class="settings-panel" :style="panelPosition">
      <section class="version-row">
        <strong>oath.tools v{{ version }}</strong>
        <button v-if="updateState?.action" @click="windowControl(updateState.action)">
          {{
            updateState.action === 'install' ? t('Перезапустить сейчас') : t('Проверить обновления')
          }}
        </button>
        <small v-if="updateState?.action === 'install' && updateState.version">
          v{{ updateState.version }}
        </small>
        <small v-else-if="updateState?.message && updateState.message !== 'Проверить GitHub'">
          {{ message(updateState.message) }}
        </small>
      </section>
      <label
        >{{ t('Язык') }}
        <select v-model="locale">
          <option v-for="(name, id) in languages" :key="id" :value="id">{{ name }}</option>
        </select></label
      >
      <label
        :title="
          t(
            'Передаёт разработчику ник Steam, данные персонажа и фарма, статистику использования, текст нераспознанных предметов и диагностику HUD.',
          )
        "
        ><input
          type="checkbox"
          :checked="usage"
          :aria-description="
            t(
              'Передаёт разработчику ник Steam, данные персонажа и фарма, статистику использования, текст нераспознанных предметов и диагностику HUD.',
            )
          "
          @change="changeUsage"
        />{{ t('Телеметрия') }}</label
      >
      <small v-if="usage && historySync.oversized" role="status">
        {{ t('Последний снимок истории слишком большой для отправки.') }}
      </small>
      <label
        ><input type="checkbox" :checked="pinMain" @change="changePin" />{{
          t('Основное окно поверх всех окон')
        }}</label
      >
      <label v-if="loginStartup.available">
        <input
          type="checkbox"
          :checked="loginStartup.checked"
          :aria-disabled="changingStartup"
          @change="changeStartup"
        />{{ t('Запускать эту копию oath.tools при входе в Windows') }}
      </label>
      <small v-if="loginStartup.available && loginStartup.failed" role="status">
        {{
          t(
            'Не удалось настроить автозапуск. Проверьте раздел «Автозагрузка приложений» в Windows.',
          )
        }}
      </small>
      <b>{{ t('Горячие клавиши') }}</b>
      <div v-for="(name, id) in labels" :key="id" class="binding">
        <span :id="`${bindingId}-${id}-action`">{{ t(name) }}</span><button
          :id="`${bindingId}-${id}-key`"
          :aria-labelledby="`${bindingId}-${id}-action ${bindingId}-${id}-key`"
          @click="
            editing = id;
            error = '';
          "
          @blur="
            editing = '';
            error = '';
          "
          @keydown="record($event, id)"
        >
          {{ editing === id ? t('Нажми сочетание') : keys[id] || t('Назначить') }}</button
        ><button
          v-if="keys[id]"
          :aria-label="t('Удалить') + ' ' + t(name)"
          @click="save(id, '', $event.currentTarget)"
        >
          ×
        </button>
      </div>
      <small v-if="error" role="alert">{{ error }}</small><button class="repo" @click="windowGit">
        GitHub ↗
      </button>
      <button class="repo" @click="reportBug">{{ t('Сообщить об ошибке') }} ↗</button>
    </div>
  </div>
</template>

<style scoped>
.settings {
  display: inline-flex;
  align-items: center;
  position: relative;
  -webkit-app-region: no-drag;
}
.settings-panel {
  position: fixed;
  box-sizing: border-box;
  z-index: 30;
  width: min(352px, calc(100vw - 16px));
  max-height: 75vh;
  overflow: auto;
  background: #202c39;
  color: #e2eaf4;
  padding: 16px;
  border: 1px solid #46586a;
  border-radius: 8px;
  box-shadow: 0 8px 24px #0008;
  display: grid;
  gap: 8px;
}
.settings-panel label {
  display: flex;
  align-items: center;
  gap: 8px;
}
.settings-panel label select {
  margin-left: auto;
}
.binding {
  display: grid;
  grid-template-columns: minmax(0, 1fr) max-content 24px;
  align-items: center;
  gap: 6px;
}
.binding span {
  overflow-wrap: anywhere;
}
.settings-panel b {
  border-top: 1px solid #40505e;
  padding-top: 8px;
}
.settings-panel button {
  font: inherit;
}
.settings-panel [role='alert'] {
  color: #ffb7a8;
}
.repo {
  justify-self: start;
}
.version-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
  border-bottom: 1px solid #41505e;
  padding-bottom: 8px;
}
.version-row small {
  width: 100%;
}
.version-row button {
  color: #a3e4cf;
}
</style>
