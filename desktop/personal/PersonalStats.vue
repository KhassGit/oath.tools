<script setup>
import ItemArtwork from '../ItemArtwork.vue';
import { riftContent, riftLevels } from './riftContent.mjs';
import PageLoading from '../PageLoading.vue';
import { ref, shallowRef, computed, watch, onMounted, onUnmounted } from 'vue';
import { coinIcon, coinName, itemIcon, currencyList } from '../marketArt';
import WindowGlyph from '../WindowGlyph.vue';
import UpdateBanner from '../UpdateBanner.vue';
import RiftHistory from './RiftHistory.vue';
import FarmCharts from './FarmCharts.vue';
import { hudFarms } from './income.mjs';
import IncomeChart from './IncomeChart.vue';
import { locale } from '../locale';
const hubTab = ref('history');
const legacy = shallowRef(null);
async function toggleLegacy() {
  legacy.value = legacy.value ? null : await window.oath.legacyRifts();
}
const settingsTab = ref('appearance');
const icons = {
  appearance: 'M2 12Q12 -2 22 12Q12 26 2 12ZM15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12Z',
  alerts: 'M4 17H20L18 14V9A6 6 0 0 0 6 9V14ZM10 20Q12 23 14 20',
  placement: 'M12 2V22M2 12H22M8 6L12 2L16 6M8 18L12 22L16 18M6 8L2 12L6 16M18 8L22 12L18 16',
  telemetry: 'M2 13H7L10 5L14 19L17 11H22',
};
const hubSections = [
  ['history', 'Rifts', 'Разломы'],
  ['currency', 'Currency', 'Валюта'],
  ['settings', 'Settings', 'Настройки'],
];
const settingsSections = [
  ['appearance', 'Appearance', 'Внешний вид'],
  ['coins', 'Currencies', 'Валюты'],
  ['alerts', 'Alerts', 'Уведомления'],
  ['placement', 'Position', 'Положение'],
  ['telemetry', 'Diagnostics', 'Диагностика'],
];
defineEmits(['visit-revealed']);
const props = defineProps({ setupHud: Boolean, targetVisit: { type: Number, default: undefined } });
const source = ref('map'),
  shortcut = ref('');
const tr = (en, ru) => (locale.value === 'ru' ? ru : en);
const hud = location.search.includes('hud=1'),
  data = shallowRef(),
  scope = ref('current'),
  error = ref(false);
const sample = ref([]),
  sampleMessage = ref(''),
  sampleBusy = ref(false);
async function previewLog() {
  sampleBusy.value = true;
  sampleMessage.value = '';
  sample.value = [];
  try {
    sample.value = await window.oath.hudLogPreview();
    if (!sample.value.length)
      sampleMessage.value = tr('No recent currency records.', 'Свежих записей по валюте пока нет.');
  } catch {
    sampleMessage.value = tr('Game log unavailable.', 'Игровой журнал недоступен.');
  } finally {
    sampleBusy.value = false;
  }
}
async function sendLog() {
  sampleBusy.value = true;
  try {
    if (!(await window.oath.sendHudLog([...sample.value]))) throw Error();
    sample.value = [];
    sampleMessage.value = tr('Report sent.', 'Отчёт отправлен.');
  } catch {
    sampleMessage.value = tr(
      'Delivery failed. Try again shortly.',
      'Отчёт не доставлен. Повторите чуть позже.',
    );
  } finally {
    sampleBusy.value = false;
  }
}
const panel = ref(null);
watch(panel, (element, previous, onCleanup) => {
  if (!element) return;
  const observer = new ResizeObserver(() =>
    window.oath.hudSize(
      element.offsetWidth,
      Math.max(element.offsetHeight, element.scrollHeight) + 2,
    ),
  );
  observer.observe(element);
  onCleanup(() => observer.disconnect());
});
let timer, stopHudUpdates;
let refreshSequence = 0;
let lastApplied = 0;
async function refresh() {
  const request = ++refreshSequence;
  try {
    const snapshot = await window.oath.stats();
    if (request <= lastApplied) return;
    data.value = snapshot;
    error.value = false;
  } catch {
    if (request <= lastApplied) return;
    error.value = true;
  }
  lastApplied = request;
}
onMounted(() => {
  window.oath.bindings().then((v) => (shortcut.value = v.hud || ''));
  refresh();
  timer = setInterval(() => {
    if (!document.hidden) refresh();
  }, 2000);
  document.addEventListener('visibilitychange', refreshVisible);
  if (hud) {
    document.body.classList.add('hud-body');
    stopHudUpdates = window.oath.onHudSettings(refresh);
  }
});
function refreshVisible() {
  if (!document.hidden) refresh();
}
onUnmounted(() => {
  lastApplied = Infinity;
  document.removeEventListener('visibilitychange', refreshVisible);
  clearInterval(timer);
  stopHudUpdates?.();
});
const settings = computed(() => data.value?.settings);
const hideHudQuote = computed(
  () =>
    (settings.value?.showGraphs === false
      ? settings.value.showMiniQuote
      : settings.value?.showQuote) === false,
);
async function change(key, value) {
  await window.oath.setHud({ [key]: value });
  await refresh();
}
const dragged = ref(null),
  marker = ref(null);
function startDrag(e, id) {
  dragged.value = id;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', id);
}
function dragOver(e, selectedGroup, id = null) {
  const from = dragged.value,
    coins = settings.value.coins;
  if (!from || (selectedGroup ? !coins.includes(from) && coins.length >= 8 : !coins.includes(from)))
    return;
  e.preventDefault();
  e.stopPropagation();
  const box = e.currentTarget.getBoundingClientRect();
  marker.value = { selectedGroup, id, after: id && e.clientY > box.top + box.height / 2 };
}
function endDrag() {
  dragged.value = null;
  marker.value = null;
}
function drop(e, selectedGroup, id = null) {
  dragOver(e, selectedGroup, id);
  if (!e.defaultPrevented) return;
  const from = dragged.value,
    after = marker.value.after,
    old = settings.value.coins;
  endDrag();
  if (from === id) return;
  const coins = old.filter((c) => c !== from);
  if (selectedGroup) coins.splice(id ? coins.indexOf(id) + Number(after) : coins.length, 0, from);
  if (coins.length !== old.length || coins.some((c, i) => c !== old[i]))
    return change('coins', coins);
}
const sessions = computed(() =>
  (data.value?.sessions || []).filter((s) =>
    hud || scope.value === 'current'
      ? s.id === data.value.current
      : scope.value === 'all' || scope.value === s.id,
  ),
);
const selected = computed(() =>
  hud || props.setupHud
    ? hudFarms(data.value?.sessions || [])
    : source.value === 'map'
      ? sessions.value.map((s) => s.farm).filter(Boolean)
      : sessions.value,
);
const visits = computed(() => {
  const all = data.value?.sessions || [];
  const reset = Math.max(0, ...all.map((s) => s.hudFarm?.start || 0));
  return all
    .flatMap((s) => s.visits || [])
    .filter((r) => r.at - r.seconds * 1000 >= reset)
    .sort((a, b) => b.at - a.at);
});
const meanSeconds = computed(() =>
  visits.value.length
    ? visits.value.reduce((sum, r) => sum + r.seconds, 0) / visits.value.length
    : 0,
);
function duration(seconds) {
  const n = Math.round(seconds);
  return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
}
const marketIncome = computed(() => {
  const totals = {};
  const seen = new Set();
  for (const farm of hudFarms(data.value?.sessions || [])) {
    for (const [id, sale] of Object.entries(farm.marketSales || {})) {
      if (sale.at < farm.start || seen.has(id)) continue;
      seen.add(id);
      totals[sale.coin] = (totals[sale.coin] || 0) + sale.amount;
    }
  }
  return totals;
});
const lastItem = computed(
  () =>
    selected.value
      .map((s) => s.lastItem)
      .filter(Boolean)
      .sort((a, b) => b.at - a.at)[0],
);
const totals = computed(() => {
  const out = {};
  for (const session of selected.value) {
    for (const [id, c] of Object.entries(session.coins ?? {})) {
      const r = (out[id] ||= { gain: 0, spent: 0 });
      r.gain += c.gain;
      r.spent += c.spent;
    }
  }
  return out;
});
const corners = computed(() => ({
  ...(settings.value?.corner === 'custom' ? { custom: tr('Custom position', 'Своя позиция') } : {}),
  'left-below-party': tr('Left, below party', 'Слева под группой'),
  'top-left': tr('Top left', 'Сверху слева'),
  'top-right': tr('Top right', 'Сверху справа'),
  'bottom-left': tr('Bottom left', 'Снизу слева'),
  'bottom-right': tr('Bottom right', 'Снизу справа'),
}));
async function windowPosition() {
  await window.oath.setHud({ corner: 'left-below-party', display: 0, offsetX: 0, offsetY: 0 });
  await refresh();
}
const confirmReset = ref(false);
async function resetStats() {
  if (await window.oath.resetHudStats()) await refresh();
  confirmReset.value = false;
}
const windowPreview = () => window.oath.previewOfferSound();
const fmt = (n) => n.toLocaleString(locale.value);
</script>
<template>
  <div
    v-if="hud && settings"
    ref="panel"
    class="personal-hud"
    :class="{ minimal: settings.showGraphs === false }"
    :style="{ fontSize: 13 * settings.scale + 'px' }"
  >
    <UpdateBanner passive />
    <div
      v-if="settings.showGraphs !== false || (settings.showRiftSummary && data?.currentVisit?.zone)"
      class="hud-heading"
    >
      <b>{{
        data?.currentVisit?.zone ||
        (data?.currentVisit
          ? tr('In a Rift', 'В разломе')
          : tr('Between Rift runs', 'Между заходами'))
      }}</b><small v-if="riftLevels(data?.currentVisit)">{{ riftLevels(data.currentVisit) }}</small
      ><small
        v-if="data?.currentVisit?.zone && riftContent(data.currentVisit) !== data.currentVisit.zone"
        >{{ riftContent(data.currentVisit) }}</small
      >
    </div>
    <div v-if="settings.showRiftSummary && visits.length" class="rift-line">
      <span
        >{{ tr('Last Rift', 'Разлом') }} <b>{{ duration(visits[0].seconds) }}</b></span
      >
      <span
        >{{ tr('Avg', 'Среднее') }} <b>{{ duration(meanSeconds) }}</b></span
      >
      <small v-if="visits[0].pickups"
        >{{ tr('Sigils', 'Сигилы') }} <b>{{ visits[0].pickups.sigils }}</b> · Core
        <b>{{ visits[0].pickups.core }}</b> · {{ tr('Revealed', 'Раскрыто') }}
        <b>{{ visits[0].pickups.reveals }}</b></small
      >
    </div>
    <FarmCharts
      :quotes="data.lootQuotes"
      :quote-date="data.quoteDate"
      :hide-graphs="settings.showGraphs === false"
      :hide-quote="hideHudQuote"
      :coins="settings.coins"
      compact
      :sessions="selected"
      :book="data.exchange || {}"
    >
      <template #last-item>
        <div v-if="lastItem && settings.showGraphs !== false" class="last-item">
          <ItemArtwork :src="itemIcon(lastItem.id, lastItem.id)" />
          <small>{{ tr('Last item', 'Последний предмет') }}</small>
          <span class="last-name" :title="data.pickupNames?.[lastItem.id] || lastItem.id"
            >{{ data.pickupNames?.[lastItem.id] || lastItem.id
            }}{{ lastItem.shard ? tr(' shard', ' · осколок') : '' }}</span
          ><span v-if="lastItem.roll != null">
            · {{ tr('Roll', 'Ролл') }} {{ lastItem.roll }}%</span
          >
        </div>
      </template>
    </FarmCharts>
    <div v-if="settings.showMarketIncome && (hud || setupHud)" class="market-income">
      <span>{{ tr('Market sales', 'Продажи на маркете') }}</span><small
        v-if="!Object.keys(marketIncome).length"
        >—</small
      ><strong v-for="(n, id) in marketIncome" :key="id"
        ><img :src="coinIcon(id)" :alt="coinName(id)" />{{ fmt(n) }}</strong
      >
    </div>
  </div>
  <div v-else-if="!hud" class="personal">
    <h1>{{ setupHud ? 'HUD' : tr('Personal stats', 'Личная статистика') }}</h1>
    <nav v-if="setupHud" class="hud-tabs">
      <button
        v-for="[id, en, ru] in hubSections"
        :key="id"
        :aria-pressed="hubTab === id"
        @click="hubTab = id"
      >
        <WindowGlyph v-if="id === 'settings'" />
        <img
          v-else
          :src="id === 'history' ? './ladder-art/rank.svg' : coinIcon('rivenstone')"
          alt=""
        />
        {{ tr(en, ru) }}
      </button>
    </nav>
    <PageLoading v-if="!settings && !error" />
    <p v-if="error" role="status">
      {{
        settings
          ? tr('Showing last available tracker data', 'Показаны последние доступные данные трекера')
          : tr('Tracker unavailable', 'Трекер недоступен')
      }}
    </p>
    <template v-if="settings">
      <label v-if="!setupHud"
        >{{ tr('Source', 'Источник') }}
        <select v-model="source">
          <option value="map">{{ tr('Map pickups', 'Фарм на картах') }}</option>
          <option value="wallet">
            {{ tr('All wallet transactions', 'Все операции кошелька') }}
          </option>
        </select></label
      >
      <label v-if="!setupHud"
        >{{ tr('Game session', 'Игровая сессия') }}
        <select v-model="scope">
          <option value="all">{{ tr('All sessions', 'Все сессии') }}</option>
          <option value="current">{{ tr('Current game log', 'Текущая сессия') }}</option>
          <option v-for="s in [...data.sessions].reverse()" :key="s.id" :value="s.id">
            {{ s.date }} · {{ s.id.slice(0, 6) }}
          </option>
        </select></label
      >
      <button v-if="setupHud && hubTab === 'history' && data.legacyAvailable" @click="toggleLegacy">
        {{
          legacy
            ? tr('Show selected league', 'Показать выбранную лигу')
            : tr('Earlier history (unverified)', 'Старая история (не проверена)')
        }}
      </button>
      <template v-if="setupHud && hubTab === 'history' && legacy">
        <p>
          {{
            tr(
              'Earlier snapshots are not included in verified totals.',
              'Старые снимки не входят в проверенные итоги.',
            )
          }}
        </p>
        <template v-for="(legacySessions, index) in legacy" :key="index">
          <RiftHistory v-if="legacySessions" :sessions="legacySessions" />
          <p v-else>
            {{
              tr('The earlier snapshot could not be read.', 'Не удалось прочитать старый снимок.')
            }}
          </p>
        </template>
      </template>
      <RiftHistory
        v-else-if="setupHud && hubTab === 'history'"
        :sessions="data.sessions"
        :target-visit="targetVisit"
        :quotes="data.lootQuotes"
        :date="data.quoteDate"
        @visit-revealed="$emit('visit-revealed', $event)"
      />
      <template v-if="!setupHud || hubTab === 'currency'">
        <div v-if="setupHud" class="session-actions">
          <h2>{{ tr('Since last HUD reset', 'С последнего сброса HUD') }}</h2>
          <div class="reset-actions">
            <button v-if="!confirmReset" @click="confirmReset = true">
              {{ tr('Reset HUD stats', 'Сбросить статистику HUD') }}
            </button>
            <template v-else
              ><span>{{
                tr(
                  'Start counting from zero? Session history is kept.',
                  'Начать отсчёт с нуля? История сессии сохранится.',
                )
              }}</span>
              <button class="ui-danger" @click="resetStats">
                {{ tr('Reset', 'Сбросить') }}</button><button @click="confirmReset = false">
                {{ tr('Cancel', 'Отмена') }}
              </button></template
            >
          </div>
        </div>
        <p v-if="setupHud || source === 'map'">
          {{
            tr(
              'Confirmed pickups in the last 60 minutes.',
              'Подтверждённые подборы за последние 60 минут.',
            )
          }}
        </p>
        <FarmCharts
          v-if="setupHud || source === 'map'"
          :quotes="data.lootQuotes"
          :quote-date="data.quoteDate"
          :hide-graphs="setupHud && settings.showGraphs === false"
          :hide-quote="setupHud && settings.showQuote === false"
          :coins="setupHud ? settings.coins : undefined"
          :sessions="selected"
          :book="data.exchange || {}"
        />
        <IncomeChart
          v-else
          :sessions="selected"
          :book="data.exchange || {}"
          :quote-date="data.quoteDate"
        />
        <div v-if="settings.showMarketIncome && (hud || setupHud)" class="market-income">
          <span>{{ tr('Market sales', 'Продажи на маркете') }}</span><small
            v-if="!Object.keys(marketIncome).length"
            >—</small
          ><strong v-for="(n, id) in marketIncome" :key="id"
            ><img :src="coinIcon(id)" :alt="coinName(id)" />{{ fmt(n) }}</strong
          >
        </div>
        <table v-if="!setupHud">
          <thead>
            <tr>
              <th>{{ tr('Currency', 'Валюта') }}</th>
              <th>{{ tr('Received', 'Получено') }}</th>
              <th v-if="source === 'wallet'">{{ tr('Spent', 'Потрачено') }}</th>
              <th v-if="source === 'wallet'">{{ tr('Net', 'Изменение') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(c, id) in totals" :key="id">
              <td>
                <img v-if="coinIcon(id)" draggable="false" :src="coinIcon(id)" />{{ coinName(id) }}
              </td>
              <td>{{ fmt(c.gain) }}</td>
              <td v-if="source === 'wallet'">{{ fmt(c.spent) }}</td>
              <td v-if="source === 'wallet'">{{ fmt(c.gain - c.spent) }}</td>
            </tr>
          </tbody>
        </table>
        <p v-if="!Object.keys(totals).length">{{ data.status }}</p>
      </template>
      <div v-if="setupHud && hubTab === 'settings'" class="hud-settings-layout">
        <nav class="hud-tabs sub">
          <button
            v-for="[id, en, ru] in settingsSections"
            :key="id"
            :aria-pressed="settingsTab === id"
            @click="settingsTab = id"
          >
            <img v-if="id === 'coins'" :src="coinIcon('gloomsilver')" alt="" />
            <svg
              v-else
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.7"
              aria-hidden="true"
            >
              <path :d="icons[id]" />
            </svg>
            {{ tr(en, ru) }}
          </button>
        </nav>
        <div v-if="settingsTab === 'appearance'" class="hud-card">
          <h2>{{ tr('HUD appearance', 'Внешний вид HUD') }}</h2>
          <aside class="currency-preview">
            <strong>{{ tr('Currency preview', 'Валюты в HUD') }}</strong>
            <kbd v-if="shortcut">{{ shortcut }}</kbd>
            <FarmCharts
              :quotes="data.lootQuotes"
              :quote-date="data.quoteDate"
              compact
              :sessions="selected"
              :book="data.exchange || {}"
              :coins="settings.coins"
              :hide-graphs="settings.showGraphs === false"
              :hide-quote="hideHudQuote"
            />
          </aside>
          <label
            ><input
              type="checkbox"
              :checked="settings.enabled"
              @change="change('enabled', $event.target.checked)"
            />
            {{ tr('Show HUD in game', 'Показывать HUD в игре') }}</label
          >
          <fieldset class="hud-mode">
            <legend>{{ tr('HUD layout', 'Вид HUD') }}</legend>
            <div class="mode-options">
              <label v-for="graphs in [true, false]" :key="String(graphs)">
                <input
                  type="radio"
                  name="hud-layout"
                  :checked="(settings.showGraphs !== false) === graphs"
                  @change="change('showGraphs', graphs)"
                />
                <span
                  ><strong>{{
                    graphs ? tr('With charts', 'С графиками') : tr('Numbers only', 'Только цифры')
                  }}</strong>
                  <small>{{
                    graphs
                      ? tr(
                          'Currency cards with income history',
                          'Карточки валют с графиками дохода',
                        )
                      : tr(
                          'Compact strip with totals and hourly rates',
                          'Компактная полоска с суммой и доходом в час',
                        )
                  }}</small></span
                >
              </label>
            </div>
          </fieldset>
          <label
            ><input
              type="checkbox"
              :checked="settings.showMarketIncome"
              @change="change('showMarketIncome', $event.target.checked)"
            />{{
              tr('Show confirmed market sales', 'Показывать подтверждённые продажи на маркете')
            }}</label
          >
          <label
            ><input
              type="checkbox"
              :checked="settings.showRiftSummary"
              @change="change('showRiftSummary', $event.target.checked)"
            />{{
              tr(
                'Show last Rift, average time and pickups',
                'Последний разлом, среднее время и подборы',
              )
            }}</label
          >

          <label
            ><input
              type="checkbox"
              :checked="settings.showQuote !== false"
              @change="change('showQuote', $event.target.checked)"
            />{{ tr('Show Exchange on full HUD', 'Показывать курс обмена в полном HUD') }}</label
          >
          <label
            ><input
              type="checkbox"
              :checked="settings.showMiniQuote !== false"
              @change="change('showMiniQuote', $event.target.checked)"
            />{{ tr('Show Exchange on mini HUD', 'Показывать курс обмена в мини-HUD') }}</label
          >
          <div class="layout">
            <label
              >{{ tr('Scale', 'Масштаб') }} {{ Math.round(settings.scale * 100) }}%
              <input
                type="range"
                min=".7"
                max="2"
                step=".1"
                :value="settings.scale"
                @change="change('scale', +$event.target.value)" /></label
            ><label
              >{{ tr('Opacity', 'Непрозрачность') }} {{ Math.round(settings.opacity * 100) }}%
              <input
                type="range"
                min=".3"
                max="1"
                step=".05"
                :value="settings.opacity"
                @change="change('opacity', +$event.target.value)"
            /></label>
          </div>
        </div>
        <fieldset v-if="settingsTab === 'coins'" class="hud-card currency-picker">
          <legend>{{ tr('HUD currencies', 'Валюты HUD') }}</legend>
          <div class="currency-columns">
            <div
              v-for="selectedGroup in [true, false]"
              :key="String(selectedGroup)"
              :class="{ 'drop-zone': marker?.selectedGroup === selectedGroup && !marker.id }"
              @dragover="dragOver($event, selectedGroup)"
              @drop="drop($event, selectedGroup)"
            >
              <h3>
                {{ selectedGroup ? tr('Shown on HUD', 'На HUD') : tr('Available', 'Доступные') }}
                <small v-if="selectedGroup">{{ settings.coins.length }} / 8</small>
              </h3>
              <p v-if="selectedGroup && !settings.coins.length">
                {{ tr('Choose a currency from the list', 'Выбери валюту из списка') }}
              </p>
              <ul>
                <li
                  v-for="id in selectedGroup
                    ? settings.coins
                    : currencyList(Object.keys(totals)).filter((c) => !settings.coins.includes(c))"
                  :key="id"
                  draggable="true"
                  :class="{
                    sortable: true,
                    before: selectedGroup && marker?.id === id && !marker.after,
                    after: selectedGroup && marker?.id === id && marker.after,
                  }"
                  @dragstart="startDrag($event, id)"
                  @dragend="endDrag"
                  @dragover="dragOver($event, selectedGroup, id)"
                  @drop="drop($event, selectedGroup, id)"
                >
                  <span
                    class="drag-handle"
                    :title="tr('Drag to reorder', 'Перетащи для смены порядка')"
                    >⠿</span
                  >
                  <button
                    type="button"
                    class="currency-row"
                    :disabled="!selectedGroup && settings.coins.length >= 8"
                    :aria-label="
                      (selectedGroup ? tr('Remove', 'Убрать') : tr('Add', 'Добавить')) +
                      ' ' +
                      coinName(id)
                    "
                    @click="
                      change(
                        'coins',
                        selectedGroup
                          ? settings.coins.filter((c) => c !== id)
                          : [...settings.coins, id],
                      )
                    "
                  >
                    <img v-if="coinIcon(id)" draggable="false" :src="coinIcon(id)" alt="" /><span
                      v-else
                      class="unknown-coin"
                      aria-hidden="true"
                      >◇</span
                    ><span>{{ coinName(id) }}</span
                    ><b aria-hidden="true">{{ selectedGroup ? '−' : '+' }}</b>
                  </button>
                </li>
              </ul>
            </div>
          </div>
          <button type="button" class="restore-coins" @click="change('coins', data.defaultCoins)">
            {{ tr('Restore default currencies', 'Вернуть валюты по умолчанию') }}
          </button>
        </fieldset>
        <div v-if="settingsTab === 'alerts'" class="hud-card">
          <h2>{{ tr('Rivenstone alerts', 'Уведомления о Rivenstone') }}</h2>
          <label
            ><input
              type="checkbox"
              :checked="settings.offerAlerts !== false"
              @change="change('offerAlerts', $event.target.checked)"
            />{{
              tr(
                'Notify about new affordable Rivenstone offers',
                'Уведомлять о новых доступных предложениях Rivenstone',
              )
            }}</label
          >
          <div v-if="settings.offerAlerts !== false" class="layout">
            <label
              >{{ tr('Rivenstone alert volume', 'Громкость уведомления Rivenstone') }} ·
              {{ Math.round((settings.offerVolume ?? 0.5) * 100) }}%
              <input
                type="range"
                min="0"
                max="1"
                step=".05"
                :value="settings.offerVolume ?? 0.5"
                @change="change('offerVolume', +$event.target.value)"
            /></label>
            <button @click="windowPreview()">{{ tr('Preview sound', 'Прослушать') }}</button>
          </div>
        </div>
        <div v-if="settingsTab === 'placement'" class="hud-card">
          <h2>{{ tr('Placement', 'Расположение') }}</h2>
          <div class="layout">
            <label
              >{{ tr('Monitor', 'Монитор') }}
              <select :value="settings.display" @change="change('display', +$event.target.value)">
                <option :value="0">{{ tr('Automatic', 'Автоматически') }}</option>
                <option v-for="d in data.displays" :key="d.id" :value="d.id">{{ d.name }}</option>
              </select></label
            ><label
              >{{ tr('Position', 'Положение') }}
              <select :value="settings.corner" @change="change('corner', $event.target.value)">
                <option v-for="(label, s) in corners" :key="s" :value="s">
                  {{ label }}
                </option>
              </select></label
            >
          </div>
          <button @click="windowPosition">{{ tr('Reset position', 'Сбросить положение') }}</button>
        </div>
        <section v-if="settingsTab === 'telemetry'" class="hud-card audit-settings">
          <h2>{{ tr('Telemetry · HUD calculations', 'Телеметрия · Расчёты HUD') }}</h2>
          <p>
            {{
              tr(
                'With Usage statistics enabled, each Rift automatically reports wallet gains, HUD credits and the time they diverged.',
                'При включённой статистике использования автоматически передаются начисления кошелька, зачёты HUD и время расхождения по каждому разлому.',
              )
            }}
          </p>
          <details>
            <summary>{{ tr('Diagnostic records', 'Диагностические записи') }}</summary>
            <button :disabled="sampleBusy" @click="previewLog">
              {{ tr('Preview records', 'Посмотреть записи') }}
            </button>
            <template v-if="sample.length">
              <pre class="sample-preview">{{ sample.join('\n') }}</pre>
              <button :disabled="sampleBusy" @click="sendLog">
                {{ tr('Send these records', 'Отправить эти записи') }}
              </button></template
            >
            <small role="status">{{ sampleMessage }}</small>
          </details>
        </section>
      </div></template
    >
  </div>
</template>
<style scoped>
.market-income,
.market-income strong {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.market-income {
  font-size: 12px;
  padding: 4px 0;
}
.market-income img {
  width: 15px;
  height: 15px;
  object-fit: contain;
}
.audit-settings p {
  margin: 0;
  color: var(--muted, #adc1cb);
}
.audit-settings details {
  border-top: 1px solid #354550;
  padding-top: 8px;
}
.audit-settings summary {
  cursor: pointer;
  color: #a9dacb;
  padding: 4px 0;
}
.personal {
  min-width: 0;
  width: 100%;
  box-sizing: border-box;
}
.personal table {
  border-collapse: collapse;
  width: 100%;
  margin: 16px 0;
}
.personal :is(th, td) {
  padding: 6px 12px;
  border-bottom: 1px solid #334453;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.personal :is(th, td):first-child {
  text-align: left;
}
.personal img,
.personal-hud img {
  height: 1.15em;
  vertical-align: middle;
  margin-right: 0.45em;
}
.layout,
fieldset {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  margin: 15px 0;
}
.layout label {
  display: grid;
  gap: 6px;
}
fieldset {
  border: 1px solid #405161;
  padding: 12px;
}

.hud-card {
  display: block;
  min-width: 0;
  margin: 16px 0;
  padding: 16px;
  background: #1b2935;
  border: 1px solid #354958;
  border-radius: 10px;
}
.personal .hud-card h2,
.session-actions h2 {
  margin: 0;
  font-size: 1.08rem;
  color: #e4edf0;
}
.hud-mode {
  border: 0;
  padding: 0;
  margin: 10px 0;
  min-width: 0;
}
.hud-mode legend {
  margin-bottom: 6px;
}
.mode-options {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 190px), 1fr));
  gap: 6px;
}
.mode-options label {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px;
  border: 1px solid #405461;
  border-radius: 5px;
  cursor: pointer;
}
.mode-options label:has(:checked) {
  background: #233d39;
  border-color: #81bda7;
}
.mode-options small {
  display: block;
  color: #b6c8cf;
}
.hud-card > label {
  display: flex;
  gap: 9px;
  align-items: center;
  min-height: 34px;
}
.hud-card .layout {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 190px), 1fr));
  gap: 16px;
  margin: 12px 0;
}
.layout input,
.layout select {
  width: 100%;
  min-width: 0;
}
.session-actions,
.reset-actions {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
}
.session-actions {
  margin: 16px 0 8px;
  justify-content: space-between;
}
.personal :is(.reset-actions, .hud-card) button {
  border: 1px solid #4e6475;
  border-radius: 6px;
  background: #263846;
  color: #e2ebef;
  padding: 7px 12px;
  min-height: 34px;
  cursor: pointer;
}
.personal .reset-actions .ui-danger {
  color: #ffd7cc;
  border-color: #a56f63;
  background: #453137;
}
.personal :is(.reset-actions, .hud-card) button:hover {
  border-color: #9bdac5;
}
.personal :is(button, input, select):focus-visible {
  outline: 2px solid #9bdac5;
  outline-offset: 2px;
}
.currency-columns {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
  gap: 18px;
}
.drop-zone {
  outline: 1px dashed #93dec2;
  outline-offset: 3px;
}
.restore-coins {
  margin-top: 12px;
}
.currency-columns h3 {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 0 0 8px;
  font-size: 1em;
}
.currency-columns h3 small {
  color: #abdcca;
  font-variant-numeric: tabular-nums;
}
.sortable {
  display: flex;
  align-items: center;
}
.sortable.before {
  box-shadow: inset 0 2px #93dec2;
}
.sortable.after {
  box-shadow: inset 0 -2px #93dec2;
}
.drag-handle {
  cursor: grab;
  color: #a4b9c9;
  padding: 5px 8px;
  user-select: none;
}
.drag-handle:active {
  cursor: grabbing;
}
.currency-columns ul {
  list-style: none;
  padding: 0;
  margin: 0;
  max-height: 300px;
  overflow: auto;
  scrollbar-width: thin;
  scrollbar-color: #52716e transparent;
  scrollbar-gutter: stable;
  overscroll-behavior: contain;
}
.personal .currency-picker .currency-row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  text-align: left;
  background: transparent;
  border: 0;
  border-bottom: 1px solid #354450;
  border-radius: 0;
  padding: 7px 8px;
}
.personal .currency-picker .currency-row:enabled:hover {
  background: #294047;
}
.currency-row img,
.unknown-coin {
  width: 23px;
  height: 23px;
  object-fit: contain;
  margin: 0;
}
.currency-row b {
  margin-left: auto;
  color: #a6d7c6;
  font-size: 18px;
}
.hud-card legend {
  padding: 0 6px;
  font-weight: 600;
}
select {
  color: inherit;
  background: #182531;
  padding: 5px;
}
.personal-hud {
  box-sizing: border-box;
  background: linear-gradient(120deg, #16252df2, #0e1722eb);
  border: 1px solid #63988866;
  color: #eff4f8;
  border-radius: 6px;
  padding: 0.4em 0.8em;
  line-height: 1.6;
  font-variant-numeric: tabular-nums;
}
.personal {
  container-type: inline-size;
}
.personal .hud-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin: 8px 0 14px;
}
.personal .hud-tabs button {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px;
  min-height: 32px;
  border: 1px solid #395261;
  background: #1b2b37;
  color: #c6d6df;
  border-radius: 3px;
  cursor: pointer;
}
.personal .hud-tabs button:hover {
  background: #283d49;
}
.personal .hud-tabs button[aria-pressed='true'] {
  border-color: #70b9a6;
  background: #27463e;
  color: #e4faf3;
}
.personal .hud-tabs img {
  width: 16px;
  height: 16px;
  object-fit: contain;
}
.hud-settings-layout {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  align-items: start;
  gap: 12px;
}
.personal .hud-tabs.sub {
  flex-direction: column;
  margin: 0;
}
.hud-settings-layout > .hud-card {
  min-width: 0;
  margin: 0;
}
.currency-preview {
  min-width: 0;
  padding: 10px;
  background: #101e28;
  border-left: 2px solid #78b9a8;
  margin-bottom: 12px;
  overflow: auto;
}
.currency-preview kbd {
  float: right;
  color: #b3c2ce;
}
@container (max-width:620px) {
  .hud-settings-layout {
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
  }
  .personal .hud-tabs.sub {
    flex-direction: row;
  }
  .personal .hud-tabs.sub button {
    padding: 5px 8px;
  }
}
.rift-line {
  display: flex;
  align-items: center;
  gap: 0.4em;
  flex-wrap: wrap;
  font-variant-numeric: tabular-nums;
}
.personal-hud.minimal {
  width: max-content;
  padding: 2px 3px;
  border-radius: 4px;
  line-height: 1.15;
}
.last-item img {
  width: 1.5em;
  height: 1.5em;
  object-fit: contain;
  vertical-align: middle;
  margin-right: 0.35em;
}
.last-name {
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}
.last-item > :not(.last-name) {
  flex: none;
}
.last-item {
  display: flex;
  align-items: center;
  gap: 0.3em;
  min-width: 0;
  white-space: nowrap;
  color: #ebc58b;
  line-height: 1.3;
  margin: 0.3em 0;
  overflow-wrap: anywhere;
}
.last-item.valuable {
  padding: 0.4em 0.6em;
  background: linear-gradient(110deg, #493522, #24272b);
  border-left: 3px solid #ffc56c;
  border-radius: 4px;
  color: #ffe2aa;
}
.pickup-price {
  display: flex;
  align-items: center;
  gap: 0.3em;
}
.pickup-price img {
  width: 1em;
  height: 1em;
}
.last-item small {
  color: #acbdc7;
  margin-right: 0.45em;
}
.personal-hud b {
  color: #abdcca;
}
:global(body.hud-body) {
  margin: 0;
  padding: 0;
  overflow: hidden;
}
:global(body.hud-body),
:global(.hud-body #app) {
  background: transparent !important;
  border: none !important;
}
.hud-heading {
  display: flex;
  align-items: baseline;
  gap: 0.5em;
  flex-wrap: wrap;
}
.hud-heading small {
  font-size: 0.77em;
  color: #b4c3cd;
  font-weight: 400;
}
.sample-preview {
  max-height: 14rem;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  background: #14212a;
  padding: 0.75rem;
}
.personal,
.personal-hud {
  user-select: none;
}
.personal :is(input, textarea, [contenteditable='true']) {
  user-select: text;
}
</style>
