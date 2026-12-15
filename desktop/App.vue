<script setup>
import ItemArtwork from './ItemArtwork.vue';
import { localTime } from './localTime.mjs';
import { matchesUnique } from './pricecheck/listingFilters.mjs';
import LeaguePicker from './LeaguePicker.vue';
import { coinIcon, coinName, itemIcon } from './marketArt';
import { baseStatSections } from './pricecheck/baseStats.mjs';
import { scanDiagnostics } from './pricecheck/scanDiagnostics.mjs';
import { scanReportFeedback } from './pricecheck/scanReportFeedback.mjs';
import WindowActions from './WindowActions.vue';
import WindowGlyph from './WindowGlyph.vue';
import SectionNav from './SectionNav.vue';
import UpdateBanner from './UpdateBanner.vue';
import ItemCard from './pricecheck/ItemCard.vue';
import PriceSummary from './pricecheck/PriceSummary.vue';
import ListingResults from './pricecheck/ListingResults.vue';
import StatGroupEditor from './pricecheck/StatGroupEditor.vue';
import SavedSearchPanel from './pricecheck/SavedSearchPanel.vue';
import SearchChoice from './SearchChoice.vue';

import { usePriceSearch } from './pricecheck/usePriceSearch';
import { ordinaryRarities } from './pricecheck/listingFilters.mjs';
import { computed, ref, onMounted, watch } from 'vue';
import './vendor/installed-theme.css';
import Settings from './Settings.vue';
import { locale, t, message } from './locale';
function navigateSection(id) {
  if (id === 'favorites') {
    favoritesOpen.value = true;
    return;
  }
  if (id === 'search') {
    favoritesOpen.value = false;
    if (!wideSearch.value) window.oath.control('wide-search');
    return;
  }
  window.oath.control(id);
}
const openHome = () => window.oath.control('home');
const fromSavedSearch = ref(false);
function selectFavorite(entry) {
  window.oath.usageView('fav-open');
  fromSavedSearch.value = !entry.route;
  openFavorite(entry);
}
function searchBack() {
  if (fromSavedSearch.value && !favoritesOpen.value) {
    favoritesOpen.value = true;
    fromSavedSearch.value = false;
  } else window.oath.control('search-back');
}

const showConversions = ref(localStorage.getItem('price-conversions') === 'on');
function toggleConversions() {
  showConversions.value = !showConversions.value;
  localStorage.setItem('price-conversions', showConversions.value ? 'on' : 'off');
}

let drag;
let suppressClick = false;
let dragFrame = 0;
let pendingPosition;
function flushWindowMove() {
  cancelAnimationFrame(dragFrame);
  dragFrame = 0;
  if (pendingPosition) window.oath.moveSearchWindow(...pendingPosition);
  pendingPosition = null;
}
function endWindowDrag() {
  flushWindowMove();
  drag = null;
}
function beginWindowDrag(e) {
  suppressClick = false;
  drag = null;
  if (
    e.button !== 0 ||
    e.pointerType !== 'mouse' ||
    e.target.closest(
      'input:not([type=checkbox]):not([type=radio]),textarea,select,[contenteditable=true],[role=slider]',
    )
  )
    return;
  const rect = e.target.getBoundingClientRect();
  if (
    e.target.clientWidth &&
    e.target.offsetWidth > e.target.clientWidth + 3 &&
    e.clientX >= rect.left + e.target.clientLeft + e.target.clientWidth
  )
    return;
  drag = { x: e.screenX, y: e.screenY, left: window.screenX, top: window.screenY };
}
function moveWindowDrag(e) {
  if (!drag || !(e.buttons & 1)) {
    drag = null;
    return;
  }
  const dx = e.screenX - drag.x,
    dy = e.screenY - drag.y;
  if (!suppressClick && Math.hypot(dx, dy) < 5) return;
  if (!suppressClick) e.currentTarget.setPointerCapture(e.pointerId);
  suppressClick = true;
  pendingPosition = [drag.left + dx, drag.top + dy];
  if (!dragFrame) dragFrame = requestAnimationFrame(flushWindowMove);
}
function guardDragClick(e) {
  if (!suppressClick || !e.detail) return;
  suppressClick = false;
  e.preventDefault();
  e.stopPropagation();
}
const wideSearch = ref(false);
const marketRefreshFailed = ref(false);
const windowLayout = () => window.oath.control(wideSearch.value ? 'compact-search' : 'wide-search');

const updateState = ref({ message: 'Проверить GitHub', action: 'check' });
function updateApp() {
  window.oath.control(updateState.value.action);
}
const {
  searchBase,
  wideRows,
  previousOffers,
  slotFilter,
  defenceFilter,
  slotLabels,
  defenceOptions,
  eligibleBase,
  baseChoices,
  setBaseFilter,
  changeBase,
  sockets,
  selectSockets,
  toggleSockets,
  ranges,
  buyout,
  levelMin,
  levelMax,
  searchRarity,
  exactUnique,
  setExact,
  favoriteLabel,
  removeLabel,
  favoritesOpen,
  favoriteFilter,
  favoriteCategory,
  filteredFavorites,
  saveLabel,
  favoriteIds,
  searchId,
  toggleSearch,
  removeListing,
  catalog,
  item,
  status,
  showPicker,
  lookup,
  rarity,
  currency,
  mods,
  statGroups,
  priceCheckBaseReveal,
  startTrade,
  gamePending,
  gameNotice,
  gameWarning,
  gameUnsent,
  windowGameSearch,
  choices,
  openFavorite,
  pick,
  selectedCount,
  coins,
  emptyPriceReason,
  display,
  groups,
  countSeller,
  currentBase,
  clearFilters,
  receiveSearchEvent,
} = usePriceSearch();
const offersSection = ref(null),
  filterSection = ref(null);
function jump(section) {
  const tree = section?.querySelector('.filter-tree');
  if (tree) tree.open = true;
  section?.scrollIntoView({ block: 'start' });
  section?.focus({ preventScroll: true });
}
const reportScan = ref(null);
const reportState = ref('');
const reportLabels = {
  busy: ['Отправляю отчёт…', 'Sending report…'],
  sent: ['Отчёт получен.', 'Report received.'],
  'needs-item': [
    'Предмет не прочитан. Наведи курсор на предмет и повтори Price Check.',
    'Item not read. Hover the item and run Price Check again.',
  ],
  limited: ['Слишком много попыток. Попробуй чуть позже.', 'Too many attempts. Try again shortly.'],
  unconfirmed: [
    'Подтверждение не пришло. Попробуй отправить тот же отчёт ещё раз.',
    'No confirmation received. Try sending the same report again.',
  ],
  failed: [
    'Не удалось отправить отчёт. Попробуй ещё раз.',
    'Could not send the report. Try again.',
  ],
};
const reportLabel = computed(
  () => reportLabels[reportState.value]?.[locale.value === 'ru' ? 0 : 1] || '',
);
async function sendScanReport() {
  const scan = reportScan.value;
  if (['busy', 'sent'].includes(reportState.value)) return;
  if (!scan?.reportKey) {
    reportState.value = 'needs-item';
    return;
  }
  reportState.value = 'busy';
  const result = await scanReportFeedback(scan.reportKey, (key) => window.oath.reportScan(key));
  if (reportScan.value === scan) reportState.value = result;
}
const scanFailure = ref(null);
const diagnosticCopy = ref('');
const scanFailureLabel = computed(() => {
  const reason = scanFailure.value?.reason;
  if (reason === 'focus')
    return t(
      'Игра потеряла фокус. Кликни в окно Broken Oath, наведи курсор на предмет и нажми свою клавишу Price Check.',
    );
  if (reason === 'copy')
    return locale.value === 'ru'
      ? 'Не удалось получить новый текст предмета из игры.'
      : 'Price Check did not receive new item text from the game.';
  if (reason === 'format')
    return locale.value === 'ru'
      ? 'Игра передала текст, но его не удалось распознать как предмет.'
      : 'The game copied text, but Price Check could not recognize an item.';
  return '';
});
async function copyScanDiagnostic() {
  const failure = scanFailure.value;
  if (!failure) return;
  try {
    await navigator.clipboard.writeText(scanDiagnostics(failure, failure.appVersion));
    if (scanFailure.value === failure) diagnosticCopy.value = 'copied';
  } catch {
    if (scanFailure.value === failure) diagnosticCopy.value = 'failed';
  }
}
const evidence = ref(null);
watch(
  () => favoritesOpen.value,
  (open) => {
    if (open) window.oath.usageView('favorites');
  },
);
const unreadModifierRows = computed(() =>
  (item.value?.scanWarnings || []).filter(
    ({ text }) =>
      !/^(?:T[0O]\s*(?:\[[^\]]*\])?\s*[·:–-]?\s*)?Riven Tier\s*:\s*one step above the T1 top[.!]?$/i.test(
        (text || '').trim(),
      ),
  ),
);
function receive(data) {
  if (data.kind === 'capture-expired') {
    scanFailure.value = null;
    reportScan.value = null;
    reportState.value = '';
    diagnosticCopy.value = '';
    evidence.value = null;
    receiveSearchEvent({
      kind: 'status',
      message: 'Не удалось начать проверку предмета. Нажмите сочетание ещё раз.',
    });
    return;
  }
  if (data.kind === 'market-refresh-state') {
    marketRefreshFailed.value = data.failed === true;
    return;
  }
  if (data.kind === 'catalog' && data.snapshotOrigin === 'live') marketRefreshFailed.value = false;
  if (data.kind === 'show-favorites') {
    favoritesOpen.value = true;
    return;
  }
  if (data.kind === 'scan-evidence') {
    evidence.value = data;
    return;
  }
  if (
    data.kind === 'scanning' ||
    (data.kind === 'item' && data.source === 'trade' && !data.background)
  )
    favoritesOpen.value = false;
  if (data.kind === 'scanning' || (data.kind === 'item' && !data.background)) {
    reportState.value = '';
    scanFailure.value = null;
    diagnosticCopy.value = '';
    reportScan.value = null;
    evidence.value = null;
  }
  if (
    data.kind === 'unreadable' ||
    (data.kind === 'item' && ['ocr', 'clipboard'].includes(data.source) && !data.background)
  ) {
    reportScan.value = data;
  }
  if (data.kind === 'unreadable') scanFailure.value = data;
  if (data.kind === 'search-layout') {
    wideSearch.value = data.wide;
    document.title = data.wide ? t('Поиск предметов') + ' · oath.tools' : 'oath.tools';
    offersSection.value?.clearTip();
    return;
  }
  if (data.kind === 'listing-card') {
    offersSection.value?.receiveCard(data);
    return;
  }
  if (['item', 'scanning', 'search-rows'].includes(data.kind)) offersSection.value?.clearTip();
  if (data.kind === 'update') {
    updateState.value = data;
    return;
  }
  receiveSearchEvent(data);
}
onMounted(() => {
  window.oath.listen(receive);
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || wideSearch.value || e.defaultPrevented) return;
    if (document.querySelector(':modal, :popover-open')) return;
    if (e.target.closest?.('input, select, textarea, [contenteditable=true]')) return;
    const editor = e.target.closest?.('details.rule-edit[open]');
    if (editor) editor.open = false;
    else window.oath.control('hide');
  });
});
</script>
<template>
  <main
    class="shell search-window"
    :class="{ wide: wideSearch }"
    @pointerdown.capture="beginWindowDrag"
    @pointermove.capture="moveWindowDrag"
    @pointerup.capture="endWindowDrag"
    @pointercancel="endWindowDrag"
    @click.capture="guardDragClick"
    @dragstart.prevent
  >
    <header class="aw-titlebar">
      <button
        v-if="wideSearch || fromSavedSearch"
        class="ui-back"
        :title="t('Назад')"
        :aria-label="t('Назад')"
        @click="searchBack"
      >
        ←
      </button>
      <button class="brand-home" :title="t('Главная')" :aria-label="t('Главная')" @click="openHome">
        <img src="/tray.png" width="18" height="18" alt="" /><strong>oath.tools</strong></button
      ><LeaguePicker />
      <SectionNav :active="favoritesOpen ? 'favorites' : 'search'" @navigate="navigateSection" />
      <button
        class="favorite-trigger"
        :title="favoriteLabel"
        :aria-label="favoriteLabel"
        :aria-expanded="favoritesOpen"
        @click="favoritesOpen = !favoritesOpen"
      >
        ★</button
      ><Settings :update-state="updateState" /><WindowActions /><button
        class="aw-close"
        :title="t('Свернуть в трей')"
        :aria-label="t('Свернуть в трей')"
        @click="windowClose"
      >
        <WindowGlyph close />
      </button>
    </header>
    <UpdateBanner />
    <KeepAlive
      ><SavedSearchPanel
        v-if="favoritesOpen"
        v-model:filter="favoriteFilter"
        v-model:category="favoriteCategory"
        :favorite-label="favoriteLabel"
        :filtered-favorites="filteredFavorites"
        :remove-label="removeLabel"
        @open="selectFavorite"
        @remove="removeListing"
    /></KeepAlive>
    <template v-if="!favoritesOpen">
      <ItemCard
        :item="item"
        :current-base="currentBase"
        :save-label="saveLabel"
        :saved="favoriteIds.has(searchId)"
        :can-report="!!reportScan && !scanFailure"
        :report-state="reportState"
        :report-label="reportLabel"
        @toggle-report="sendScanReport"
        @toggle-favorite="toggleSearch"
        @start-trade="startTrade"
        @toggle-picker="showPicker = !showPicker"
      />

      <div v-show="reportState" class="scan-report-status" :data-state="reportState" role="status">
        {{ reportLabel }}
      </div>
      <div class="search-workspace">
        <div class="scrollbody">
          <PriceSummary
            v-if="item"
            :item="item"
            :offer="display[0]"
            :groups="groups"
            :currency="currency"
            :search-base="searchBase"
            :search-rarity="searchRarity"
            :exact-unique="exactUnique"
            :show-conversions="showConversions"
            :exchange="catalog.exchange"
            :catalog="catalog"
          />
          <div v-if="showPicker" class="picker">
            <div>
              <input
                v-model="lookup"
                :placeholder="t('Название, база или ID предмета')"
                :aria-label="t('Поиск предмета')"
              /><SearchChoice
                v-model="rarity"
                :options="[
                  { value: '', label: t('Любая редкость') },
                  ...['Non-unique', ...ordinaryRarities, 'Unique'].map((r) => ({
                    value: r,
                    label: t(r === 'Non-unique' ? 'Неуникальные' : r),
                  })),
                ]"
              />
            </div>
            <h2 v-if="!item && !lookup && !status && choices.length" class="browse-title">
              {{ t('Поиск предметов') }}
            </h2>
            <ul v-if="lookup || (!item && !status && choices.length)">
              <li v-for="c in choices" :key="c.uid + '|' + c.base">
                <button @click="pick(c)">
                  <ItemArtwork :src="itemIcon(c.base, c.uid)" class="browse-icon" /> {{ c.name }}
                  <small v-if="c.uid">{{
                    catalog.primalUniques?.includes(c.uid) ? 'Primal' : t('Обычный уник')
                  }}</small>
                  <small>{{ catalog.baseHints?.[c.base] || c.uid || c.base }}</small>
                </button>
              </li>
              <li v-if="!choices.length">{{ t('Совпадений нет') }}</li>
            </ul>
          </div>
          <div v-if="status" class="status scan-state" role="status">
            <span aria-hidden="true">{{ status === 'Распознаю предмет…' ? '⌕' : 'ⓘ' }}</span>{{
              scanFailureLabel || message(status)
            }}
          </div>
          <div v-if="status && scanFailure" class="scan-diagnostic">
            <small v-if="scanFailure.base">
              {{ locale === 'ru' ? 'Для отчёта: ' : 'For this report: ' }}
              {{ scanFailure.title || catalog.bases?.[scanFailure.base] || scanFailure.base }}
            </small>
            <button
              type="button"
              class="ui-primary"
              :disabled="['busy', 'sent'].includes(reportState)"
              @click="sendScanReport"
            >
              {{
                ['busy', 'sent'].includes(reportState)
                  ? reportLabel
                  : locale === 'ru'
                    ? 'Сообщить об ошибке'
                    : 'Report a problem'
              }}
            </button>
            <button type="button" class="ui-secondary" @click="copyScanDiagnostic">
              {{ locale === 'ru' ? 'Копировать диагностику' : 'Copy diagnostics' }}
            </button>
            <small v-if="diagnosticCopy" role="status">
              {{
                diagnosticCopy === 'copied'
                  ? locale === 'ru'
                    ? 'Скопировано без текста предмета.'
                    : 'Copied without item text.'
                  : locale === 'ru'
                    ? 'Не удалось скопировать.'
                    : 'Could not copy.'
              }}
            </small>
          </div>
          <div class="columns">
            <section v-if="item" ref="filterSection" class="left" tabindex="-1">
              <div v-if="item.uid" class="scope" :aria-label="t('Область поиска')">
                <button :aria-pressed="exactUnique" @click="setExact(true)">
                  {{ t('Этот уник') }}</button><button
                  :aria-pressed="!exactUnique"
                  @click="setExact(false)"
                >
                  {{ t('По базе') }} · {{ currentBase }}
                </button>
              </div>
              <nav class="jumpbar">
                <button :aria-pressed="wideSearch" @click="windowLayout">
                  {{ t(wideSearch ? 'Компактный вид' : 'Широкий поиск') }}</button><button
                  @click="jump(filterSection)"
                >
                  {{ t('Модификаторы') }}</button
                ><button @click="offersSection?.focusResults()">
                  {{ t('Предложения') }} <b>{{ display.length }}</b> ↓</button
                ><button
                  v-if="
                    buyout.min !== '' ||
                    buyout.max !== '' ||
                    Object.values(ranges).some((r) => r.min || r.max) ||
                    slotFilter ||
                    defenceFilter ||
                    statGroups.length ||
                    searchBase !== item.base ||
                    selectedCount ||
                    currency ||
                    sockets !== '' ||
                    levelMin ||
                    levelMax ||
                    searchRarity
                  "
                  @click="clearFilters"
                >
                  {{ t('Сбросить фильтры') }}
                </button>
              </nav>
              <aside v-if="item.identityOnly" class="scan-warnings" role="note">
                {{
                  t(
                    item.catalogStale
                      ? 'Каталог модов не подтверждён для этой проверки. Проверь предмет снова после обновления игры.'
                      : 'Предмет распознан. Из-за формата или версии каталога моды не применены автоматически.',
                  )
                }}
              </aside>
              <aside v-if="item.olderRoll" class="scan-warnings" role="note">
                {{ t('Старый ролл: значения предмета могут отличаться от текущих диапазонов.') }}
              </aside>
              <details open class="base-controls filter-tree">
                <summary>
                  <strong>{{ t('Фильтры') }}</strong>
                </summary>
                <div class="filter-branches">
                  <details class="base-controls">
                    <summary>
                      <strong>{{ t('Торговля') }}</strong>
                    </summary>
                    <div class="base-scope">
                      <label
                        ><span>{{ t('Цена за единицу') }}</span
                        ><SearchChoice
                          v-model="currency"
                          :options="[
                            {
                              value: '',
                              label: t('Эквивалент Gloomsilver'),
                              icon: coinIcon('gloomsilver'),
                            },
                            ...coins.map((id) => ({
                              value: id,
                              label: coinName(id),
                              icon: coinIcon(id),
                            })),
                          ]"
                      /></label>
                      <label
                        ><span>{{ t('Диапазон цены') }}</span
                        ><span class="range-pair"
                          ><input
                            v-for="end in ['min', 'max']"
                            :key="end"
                            type="number"
                            step="any"
                            min="0"
                            :value="buyout[end]"
                            :aria-label="
                              t('Цена за единицу') + ' ' + t(end === 'min' ? 'От' : 'До')
                            "
                            :placeholder="t(end === 'min' ? 'От' : 'До')"
                            @input="buyout[end] = $event.target.value" /></span
                      ></label>
                    </div>
                  </details>
                  <details
                    :key="priceCheckBaseReveal"
                    class="base-controls"
                    :open="wideSearch || priceCheckBaseReveal > 0"
                  >
                    <summary>
                      <strong>{{ t('База поиска') }}</strong><span>{{ currentBase }}</span>
                    </summary>
                    <div class="base-scope">
                      <label
                        >{{ t('Тип предмета')
                        }}<SearchChoice
                          :model-value="slotFilter"
                          :options="[
                            { value: '', label: t('Все слоты') },
                            ...Object.entries(slotLabels).map(([value, key]) => ({
                              value,
                              label: t(key),
                            })),
                          ]"
                          @update:model-value="(v) => setBaseFilter('slot', v)" /></label
                      ><label
                        >{{ t('Защита базы')
                        }}<SearchChoice
                          :model-value="defenceFilter"
                          :options="defenceOptions"
                          @update:model-value="(v) => setBaseFilter('defence', v)" /></label
                      ><label
                        >{{ t('База поиска') }}
                        <SearchChoice
                          :model-value="searchBase"
                          pin-empty-option
                          :options="[
                            { value: '', label: t('Любая база') },
                            ...baseChoices.map(([id, name]) => ({
                              value: id,
                              label: name,
                              detail: catalog.baseHints?.[id],
                            })),
                          ]"
                          @update:model-value="changeBase" /></label
                      ><label v-if="!exactUnique"
                        >{{ t('Редкость') }}
                        <SearchChoice
                          v-model="searchRarity"
                          :options="[
                            { value: '', label: t('Любая редкость') },
                            ...['Non-unique', ...ordinaryRarities, 'Unique'].map((r) => ({
                              value: r,
                              label: t(r === 'Non-unique' ? 'Неуникальные' : r),
                            })),
                          ]"
                      /></label>
                    </div>
                  </details>
                  <details class="base-controls">
                    <summary>
                      <strong>{{ t('Гнёзда для рун') }}</strong><span>{{ sockets }}</span>
                    </summary>
                    <div class="base-scope">
                      <div class="socket-filter">
                        <label class="socket-toggle"
                          ><input
                            type="checkbox"
                            :checked="sockets !== ''"
                            @change="toggleSockets($event.target.checked)"
                          /><span>{{ t('Гнёзда для рун') }}</span></label
                        >
                        <SearchChoice
                          :model-value="sockets"
                          :label="t('Гнёзда для рун')"
                          :options="[
                            { value: '', label: t('Любое количество') },
                            ...[0, 1, 2, 3, 4].map((n) => ({ value: String(n), label: String(n) })),
                          ]"
                          @update:model-value="selectSockets"
                        />
                      </div>
                    </div>
                  </details>
                  <details
                    v-for="section in baseStatSections"
                    :key="section.title"
                    class="base-controls"
                  >
                    <summary>
                      <strong>{{ t(section.title) }}</strong>
                    </summary>
                    <div class="base-scope numeric-scope">
                      <label v-for="[key, name] in section.fields" :key="key"
                        ><span>{{ t(name) }}</span
                        ><span class="range-pair"
                          ><input
                            v-for="end in ['min', 'max']"
                            :key="end"
                            type="number"
                            step="any"
                            :placeholder="t(end === 'min' ? 'От' : 'До')"
                            :aria-label="t(name) + ' ' + t(end === 'min' ? 'От' : 'До')"
                            :value="ranges[key]?.[end]"
                            @input="
                              ranges[key] = { ...ranges[key], [end]: $event.target.value }
                            " /></span
                      ></label>
                      <label v-if="section.title === 'Requirements'">
                        <span>{{ t('Item level') }}</span><span class="range-pair"
                          ><input
                            v-model="levelMin"
                            type="number"
                            min="1"
                            :placeholder="t('От')"
                            :aria-label="t('Минимальный item level')"
                          /><input
                            v-model="levelMax"
                            type="number"
                            min="1"
                            :placeholder="t('До')"
                            :aria-label="t('Максимальный item level')"
                          /> </span
                      ></label>
                    </div>
                  </details>
                  <div class="mod-heading">
                    <h2>
                      {{ t('Модификаторы') }}
                      <small v-if="selectedCount">{{ selectedCount }} {{ t('выбрано') }}</small>
                    </h2>
                  </div>

                  <StatGroupEditor
                    v-model="statGroups"
                    :mods="mods"
                    :item="item"
                    :catalog="catalog"
                    :search-base="searchBase"
                    :slot-filter="slotFilter"
                    :defence-filter="defenceFilter"
                    :eligible-base="eligibleBase"
                  />

                  <aside v-if="unreadModifierRows.length" class="scan-warnings" role="status">
                    <strong>{{ t('Проверь строки тултипа') }}</strong>
                    <div v-for="w in unreadModifierRows" :key="w.row">
                      #{{ w.row }} · {{ w.tier }} · {{ w.text || t('Текст не прочитан') }}
                    </div>
                  </aside>
                </div>
              </details>
              <div class="mod-search-action">
                <button class="game-primary" :disabled="gamePending" @click="windowGameSearch">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    width="15"
                    height="15"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <circle cx="10" cy="10" r="6" />
                    <path d="m15 15 6 6" /></svg
                  >{{
                    item.catalogStale
                      ? locale === 'ru'
                        ? 'Искать только по названию'
                        : 'Search by item name only'
                      : t('Искать на рынке игры')
                  }}
                  <small class="beta-label">Beta</small>
                </button>
                <small
                  v-if="gameNotice"
                  class="game-notice"
                  :class="{ 'game-warning': gameWarning }"
                  role="status"
                >
                  {{ t(gameNotice) }}
                  <template v-if="gameUnsent.length">
                    <br />
                    {{ t('Not sent to the game:') }} {{ gameUnsent.join('; ') }}
                  </template>
                </small>
              </div>
            </section>
          </div>
        </div>
        <ListingResults
          v-if="item"
          ref="offersSection"
          v-model:currency="currency"
          :display="display"
          :previous-offers="previousOffers"
          :empty-price-reason="emptyPriceReason"
          :selected-count="selectedCount"
          :emberforged-only="Boolean(exactUnique && /^Emberforged /i.test(item.title))"
          :exact-count="
            item.uid && !display.length
              ? item.rows?.filter((row) =>
                  matchesUnique(
                    row,
                    item.uid,
                    /^Emberforged /i.test(item.title),
                    item.legacyIdentityBase,
                  ),
                ).length
              : 0
          "
          :coins="coins"
          :count-seller="countSeller"
          :show-conversions="showConversions"
          :catalog="catalog"
          :search-base="searchBase"
          :loading="searchBase !== item.base && !wideRows"
          @show-exact="clearFilters"
          @toggle-conversions="toggleConversions"
        />
      </div>
      <footer>
        <span v-if="catalog.date">
          <b aria-hidden="true">●</b>
          <template v-if="catalog.snapshotOrigin === 'cached'"
            >{{ t('Сохранённый снимок') }} ·
          </template>
          {{ t('Лотов в снимке рынка') }} · {{ catalog.count?.toLocaleString(locale) ?? '—' }} ·
          <time :datetime="catalog.date">{{ localTime(catalog.date, locale) }}</time><span
            v-if="catalog.capped"
          >
            · {{ t('лимит выдачи API') }}</span
          >
        </span>
        <span v-else-if="marketRefreshFailed" role="status">{{
          t('Ошибка обновления рынка')
        }}</span>
        <span v-else>{{ t('Снимок рынка ещё не получен') }}</span>
        <button
          v-if="updateState.action !== 'install'"
          :disabled="!updateState.action"
          @click="updateApp"
        >
          {{ message(updateState.message) }}
        </button>
      </footer>
    </template>
  </main>
</template>
<script>
export default {
  methods: {
    windowHide() {
      window.oath.control('hide');
    },
    windowClose() {
      window.oath.control('close');
    },
  },
};
</script>

<style scoped src="./pricecheck/priceCheck.css"></style>

<style>
.oath-item-tip.oath-item-tip {
  --tip-accent: #a6d7cd;
  background: #14222c;
  border: 1px solid var(--tip-accent);
  color: #dae6ed;
  border-radius: 6px;
  box-shadow: 0 6px 22px #0008;
  padding: 14px;
}
.oath-item-tip[data-rarity='unique'] {
  --tip-accent: #e8a55f;
}
.oath-item-tip[data-rarity='rare'] {
  --tip-accent: #dbc17e;
}
.oath-item-tip[data-rarity='magic'] {
  --tip-accent: #adb4ef;
}
.oath-item-tip.oath-item-tip :is(h3, strong) {
  color: var(--tip-accent);
  font: inherit;
  font-weight: 700;
}
.oath-item-tip .lot-affix > span:first-child,
.oath-item-tip .readable-mods li > span:first-child {
  flex: 1;
}
</style>
