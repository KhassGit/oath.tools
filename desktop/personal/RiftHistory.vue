<script setup>
import { createRiftHistoryClock, updateRiftHistoryStamp } from './riftHistoryClock.mjs';
import './hudSection.css';
import { visitDuration, visitEstimate, sigilName } from './visitSummary.mjs';
import { computed, ref, nextTick, watch, inject, provide } from 'vue';
import SearchChoice from '../SearchChoice.vue';
import { locale } from '../locale';
import drops from '../uniqueDrops.json';
import catalogue from '../guides/cubeItems.json';
import { coinIcon, coinName, itemIcon } from '../marketArt';
import { riftContent, riftLevels } from './riftContent.mjs';
import sigilIcons from './sigilIcons.json';
function sigilIcon(name) {
  const key = sigilIcons[name.split('·')[0].trim()];
  return key ? './sigil-art/' + key + '.webp' : undefined;
}
import LadderTooltip from '../LadderTooltip.vue';
import SlotPrice from '../SlotPrice.vue';
import EntryArt from '../guides/EntryArt.vue';
import { uniqueTooltip } from '../guides/uniqueTooltip';
import runCatalog from './runCatalog.json';
import { aggregateItemPickups } from './lootEstimate.mjs';
import { pinnacleFragmentName } from './pinnacleFragments.mjs';
const emit = defineEmits(['visit-revealed']);
const props = defineProps({
  adminAnalytics: Boolean,
  targetVisit: { type: Number, default: undefined },
  sessions: { type: Array, default: undefined },
  quotes: { type: Object, default: undefined },
  date: { type: String, default: undefined },
});
provide('rift-table-sort', new Map());
const tip = ref(null);
import HudDataTable from './HudDataTable.vue';
const timeWidth = '8.5rem';
const columns = [
  ['recent', 'Last pickup', 'Подобран', timeWidth],
  ['name', 'Item', 'Предмет', '27%'],
  ['zone', 'Last pickup location', 'Где подобран', '23%'],
  ['unit', 'Unit price', 'За штуку'],
  ['count', 'Qty', 'Кол-во'],
  ['value', 'Total value', 'Стоимость'],
];
function showTip(event, id) {
  const item = names.value.get(id);
  tip.value.show(
    event.currentTarget,
    uniqueTooltip(item, item?.base, id, item?.name || id, tr('Unique', 'Уникальный предмет')),
  );
}
const savedSection = localStorage.getItem('rift-history-section');
const section = ref(
  ['currency', 'sigils', 'reds', 'uniques', 'chase'].includes(savedSection)
    ? savedSection
    : 'visits',
);
function selectSection(id) {
  section.value = id;
  localStorage.setItem('rift-history-section', id);
}
const visitsPanel = ref(null);
const visitTable = ref(null);
function periodStart(days) {
  const cutoff = Date.now() - days * 86400000;
  return props.adminAnalytics ? cutoff : cutoff - new Date(cutoff).getTimezoneOffset() * 60000;
}
const days = ref(props.targetVisit && props.targetVisit < periodStart(7) ? 0 : 7);
const highlightedExit = ref(null);

const tr = (en, ru) => (locale.value === 'ru' ? ru : en);
const historyClock = computed(() => createRiftHistoryClock(locale.value, props.adminAnalytics));
const endTime = (row) => historyClock.value.format(row);
const reportTime = (row) => historyClock.value.value(row);
const reportTimeHint = (row) =>
  props.adminAnalytics && !historyClock.value.verified(row)
    ? tr(
        'Source clock shown without conversion to Moscow time',
        'Показано время из лога без перевода в МСК',
      )
    : undefined;
const elapsed = (n) => visitDuration(n, tr);
const historicalMapNames = {
  'Утёс: Бледный': 'Pale Cliff',
  'Пустырь: Плавильный': 'Smelting Wasteland',
  'Шпиль: Железный': 'Iron Spire',
};
const mapLabel = (zone) => (locale.value === 'en' ? historicalMapNames[zone] : '') || zone;
function mapLines(zone) {
  return (mapLabel(zone) || '—').split(/\s+·\s+/);
}
const zoneFilter = ref('');
const contentFilter = ref('');
function recordsInPeriod(field) {
  const cutoff = days.value ? periodStart(days.value) : 0;
  return props.sessions
    .flatMap((session) => session[field] || [])
    .filter((row) => reportTime(row) >= cutoff);
}
const periodRuns = computed(() =>
  recordsInPeriod('visits').sort((a, b) => reportTime(b) - reportTime(a)),
);
const periodEvents = computed(() => recordsInPeriod('lootEvents'));
const periodClears = computed(() => recordsInPeriod('clearReports'));
const locationsInPeriod = computed(() => [
  ...periodRuns.value.map((row) => row.pickups),
  ...periodClears.value.map((row) => row.pickups),
  ...periodEvents.value,
]);
const contentOptions = computed(() =>
  [...new Set(locationsInPeriod.value.map(riftContent).filter(Boolean))].sort(),
);
const zones = computed(() =>
  [...new Set(locationsInPeriod.value.map((row) => row?.zone).filter(Boolean))].sort(),
);
watch(zones, (options) => {
  if (!options.includes(zoneFilter.value)) zoneFilter.value = '';
});
watch(contentOptions, (options) => {
  if (!options.includes(contentFilter.value)) contentFilter.value = '';
});
const runs = computed(() =>
  periodRuns.value.filter(
    (r) =>
      (!zoneFilter.value || r.pickups?.zone === zoneFilter.value) &&
      (!contentFilter.value || riftContent(r.pickups) === contentFilter.value),
  ),
);
const goldFilter = ref('');
const goldStatus = (p) =>
  p?.goldDropped != null ? 'assigned' : p?.goldPicked != null ? 'picked' : 'missing';
const goldCoverage = computed(() => {
  const counts = { assigned: 0, picked: 0, missing: 0 };
  for (const r of runs.value) counts[goldStatus(r.pickups)]++;
  return counts;
});
const visibleVisits = computed(() =>
  goldFilter.value
    ? runs.value.filter((r) => goldStatus(r.pickups) === goldFilter.value)
    : runs.value,
);
const summary = computed(() => {
  let seconds = 0,
    sigils = 0,
    core = 0,
    covered = 0;
  const itemEvents = [];
  const last = new Map();
  const sigilNames = new Map();
  const sigilEvents = new Map(),
    locations = new Map();
  for (const r of runs.value) {
    seconds += r.seconds;
    if (!r.pickups) continue;
    covered++;
  }
  for (const e of periodEvents.value) {
    if (
      (zoneFilter.value && e.zone !== zoneFilter.value) ||
      (contentFilter.value && riftContent(e) !== contentFilter.value)
    )
      continue;
    covered ||= 1;
    if (e.type === 'sigil') {
      sigils += e.n;
      sigilNames.set(e.id, (sigilNames.get(e.id) || 0) + e.n);
    }
    if (e.type === 'sigil' || e.type === 'core') {
      const key = JSON.stringify([e.start ?? e.at, e.zone, e.sigilKey ?? e.id]);
      const variant = e.sigilKey ? sigilName(e.sigilKey) : null;
      const row = sigilEvents.get(key) || {
        key,
        name: e.id,
        zone: e.zone,
        at: e.at,
        start: e.start,
        count: 0,
        downside: variant?.downsides.join(' · '),
        tip: variant
          ? variant.text
          : e.type === 'core'
            ? tr('Opens The Core', 'Открывает The Core')
            : e.id,
      };
      row.count += e.n;
      updateRiftHistoryStamp(row, e);
      sigilEvents.set(key, row);
    }
    if (e.type === 'core') core += e.n;
    if (e.type === 'item') {
      if (e.at >= (last.get(e.id) || 0)) locations.set(e.id, e);
      itemEvents.push(e);
      last.set(e.id, Math.max(e.at, last.get(e.id) || 0));
    }
  }
  return {
    last,
    locations,
    sigilEvents,
    sigilNames: [...sigilNames].sort((a, b) => b[1] - a[1]),
    seconds,
    sigils,
    core,
    covered,
    items: aggregateItemPickups(itemEvents, props.quotes, props.date),
  };
});
const names = computed(() => new Map(catalogue.uniques.map((u) => [u.id, u])));
const itemGroups = computed(() => [
  {
    id: 'uniques',
    label: tr('Unique pickups', 'Подобранные уники'),
    rows: summary.value.items.filter(([id]) => names.value.has(id)),
  },
  {
    id: 'chase',
    label: tr('Chase pickups', 'Подобранные Chase'),
    rows: summary.value.items.filter(([id]) => drops[id]?.flags?.includes('Chase')),
  },
]);
const sigRows = computed(() => [...summary.value.sigilEvents.values()]);
const exits = computed(
  () =>
    new Map(runs.value.filter((r) => r.pickups?.start != null).map((r) => [r.pickups.start, r.at])),
);
function canJump(zone, start) {
  return typeof zone === 'string' && !!zone.trim() && exits.value.has(start);
}
function jump(start) {
  if (exits.value.has(start)) revealVisit(exits.value.get(start));
}
let visitPulse;
async function revealVisit(at) {
  highlightedExit.value = at;
  goldFilter.value = '';
  selectSection('visits');
  await nextTick();
  visitTable.value?.reveal(at);
  await nextTick();
  const cell = visitsPanel.value?.querySelector('[data-exit="' + at + '"]');
  if (!cell || highlightedExit.value !== at) return;
  visitPulse?.cancel();
  if (at === props.targetVisit) emit('visit-revealed', at);
  cell.focus({ preventScroll: true });
  cell.scrollIntoView({ block: 'center', behavior: 'instant' });
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    visitPulse = cell.parentElement.animate(
      [
        { backgroundColor: '#294c4c' },
        { backgroundColor: '#548e82' },
        { backgroundColor: '#294c4c' },
      ],
      { duration: 1000, iterations: 3, easing: 'ease-in-out' },
    );
  }
}
watch(
  () =>
    props.targetVisit && runs.value.some((r) => r.at === props.targetVisit)
      ? props.targetVisit
      : null,
  (at) => {
    if (at != null) revealVisit(at);
  },
  { immediate: true, flush: 'post' },
);
const coinFilter = ref('');
const coinRows = computed(() =>
  runs.value.flatMap((r) =>
    Object.entries(r.pickups?.coins || {})
      .filter(([, v]) => v.gain > 0)
      .map(([id, v]) => ({
        id,
        name: coinName(id),
        zone: r.pickups.zone,
        at: r.at,
        start: r.pickups.start,
        count: v.gain,
      })),
  ),
);
const currencyPriority = { rivenstone: 0, gloomsilver: 1, oathsteel: 2, gold: 3 };
const coinOptions = computed(() =>
  [...new Set(coinRows.value.map((c) => c.id))]
    .map((value) => ({ value, label: coinName(value), icon: coinIcon(value) }))
    .sort(
      (a, b) =>
        (currencyPriority[a.value] ?? 4) - (currencyPriority[b.value] ?? 4) ||
        a.label.localeCompare(b.label, locale.value),
    ),
);
const marketItem = inject('rift-market-item', null);
const lootLines = computed(() => {
  const visit = runs.value.find((r) => r.at === lootRow.value);
  return (estimates.value.get(visit)?.lines || [])
    .map((line) => {
      const { id, kind } = line;
      const market = marketItem?.(kind, id);
      return {
        ...line,
        market,
        label:
          kind === 'coins'
            ? coinName(id)
            : pinnacleFragmentName(id, locale.value) ||
              market?.name ||
              names.value.get(id)?.name ||
              id.replaceAll('_', ' '),
        icon:
          kind === 'coins'
            ? coinIcon(id)
            : itemIcon(names.value.get(id)?.base || id, id) || sigilIcon(id),
      };
    })
    .sort(
      (a, b) => (b.value ?? -1) - (a.value ?? -1) || a.label.localeCompare(b.label, locale.value),
    );
});
const lootRow = ref(null);
const atlasRow = ref(null);
function sigilBreakdown(ids = []) {
  const counts = new Map(),
    totals = new Map();
  for (const id of ids) counts.set(id, (counts.get(id) || 0) + 1);
  const variants = Array.from(counts, ([id, count]) => {
    const sigil = sigilName(id);
    const total = sigil.amount == null ? null : sigil.amount * count;
    if (total != null) totals.set(sigil.template, (totals.get(sigil.template) || 0) + total);
    return { ...sigil, id, count, total };
  });
  return { variants, totals };
}
function bonusNumber(n) {
  return n.toLocaleString(locale.value, { maximumFractionDigits: 2 });
}
const sigilRow = ref(null);
function atlasTotals(ids) {
  const sums = new Map();
  for (const id of new Set(ids))
    for (const { Stat, Where, V } of runCatalog.effects[id] || []) {
      const key = Stat + ':' + Where;
      sums.set(key, (sums.get(key) || 0) + V);
    }
  return [...sums].map(([key, value]) => {
    const [stat, where] = key.split(':');
    return {
      key,
      label: stat.replace(/([a-z])([A-Z])/g, '$1 $2'),
      where,
      value,
      unit: ['GuardRolls', 'GuardRares', 'GuardMods', 'RareAffixes'].includes(stat) ? '' : '%',
    };
  });
}
const visitCols = [
  ['at', 'Exit', 'Выход', timeWidth],
  ['zone', 'Map', 'Карта', '24%'],
  ['seconds', 'Duration', 'Время'],
  ['atlas', 'Atlas', 'Атлас'],
  ['used', 'Sigils used', 'Сигилы захода'],
  ['coreVariant', 'Core', 'Ядро'],
  ['profit', 'Loot value', 'Оценка добычи'],
  ['gold', 'Gold dropped', 'Выпало золота', '14%'],
];
const estimates = computed(
  () => new Map(runs.value.map((r) => [r, visitEstimate(r, props.quotes, props.date)])),
);
function visitValue(r, k) {
  if (k === 'items')
    return r.pickups?.redIds?.map((id) => names.value.get(id)?.name || id).join(', ');
  if (k === 'zone') return mapLabel(r.pickups?.zone);
  if (k === 'gold') return r.pickups?.goldDropped ?? r.pickups?.goldPicked ?? null;
  if (k === 'profit') return estimates.value.get(r)?.value;
  if (k === 'coreVariant')
    return (
      r.pickups?.coreVariant?.replace(/^core_/, '').replaceAll('_', ' ') ||
      (r.pickups?.corePressure ? 'Core' : null)
    );
  if (k === 'atlas') return r.pickups?.atlasNodes?.length ?? null;
  if (k === 'used') return r.pickups?.usedCount ?? r.pickups?.usedSigils?.length;
  return r[k] ?? r.pickups?.[k];
}
function itemValue([id, aggregate], k) {
  if (k === 'name') return names.value.get(id)?.name || id;
  if (k === 'zone') return summary.value.locations.get(id)?.zone;
  if (k === 'recent') return summary.value.last.get(id);
  if (k === 'count') return aggregate.quantity;
  return k === 'value' ? aggregate.value : aggregate.rate;
}
const redRows = computed(() =>
  periodClears.value.filter(
    (r) =>
      (!zoneFilter.value || r.pickups?.zone === zoneFilter.value) &&
      (!contentFilter.value || riftContent(r.pickups) === contentFilter.value),
  ),
);
</script>
<template>
  <section class="rift-history">
    <LadderTooltip ref="tip" />
    <small v-if="quotes?.referenceLeague"
      >{{ tr('Reference prices', 'Справочные цены') }} · {{ quotes.referenceLeague }}</small
    >
    <header>
      <h2>
        {{ tr('Rift history', 'История разломов')
        }}<small v-if="adminAnalytics"> &middot; {{ tr('MSK', 'МСК') }}</small>
      </h2>
      <div class="periods" :aria-label="tr('Period', 'Период')">
        <button
          v-for="d in [1, 7, 30, 0]"
          :key="d"
          type="button"
          :aria-pressed="days === d"
          @click="days = d"
        >
          {{ d === 1 ? '24 ' + tr('h', 'ч') : d ? d + ' ' + tr('days', 'дн.') : tr('All', 'Всё') }}
        </button>
      </div>
    </header>
    <div class="content-filters">
      <label
        >{{ tr('Map', 'Карта') }}
        <SearchChoice
          v-model="zoneFilter"
          :label="tr('Map', 'Карта')"
          :options="[
            { value: '', label: tr('All maps', 'Все карты') },
            ...zones.map((z) => ({ value: z, label: mapLabel(z) })),
          ]"
      /></label>
      <label
        >{{ tr('Content', 'Контент') }}
        <SearchChoice
          v-model="contentFilter"
          :label="tr('Content', 'Контент')"
          :options="[
            { value: '', label: tr('All content', 'Весь контент') },
            ...contentOptions.map((value) => ({ value, label: value })),
          ]"
        />
      </label>
    </div>
    <p v-if="!runs.length && !redRows.length && !summary.covered">
      {{
        tr(
          'No recorded Rift exits in this period.',
          'За этот период выходов из разломов не записано.',
        )
      }}
    </p>
    <template v-else>
      <div class="metrics">
        <div>
          <small>{{ tr('Recorded Rift visits', 'Заходы в разломы') }}</small><b>{{
            runs.length
          }}</b>
        </div>
        <div>
          <small>{{ tr('Total time in Rifts', 'Всего времени в разломах') }}</small><b>{{
            elapsed(summary.seconds)
          }}</b>
        </div>
        <div>
          <small>{{ tr('Average time per Rift visit', 'Среднее время за заход') }}</small><b>{{
            runs.length ? elapsed(summary.seconds / runs.length) : '—'
          }}</b>
        </div>
      </div>
      <div class="history-layout">
        <nav class="history-menu" :aria-label="tr('History sections', 'Разделы истории')">
          <button
            type="button"
            :aria-pressed="section === 'currency'"
            @click="selectSection('currency')"
          >
            <img :src="coinIcon('rivenstone')" alt="" />{{
              tr('Currency pickups', 'Подобранная валюта')
            }}<b>{{ coinOptions.length }}</b>
          </button>
          <button
            type="button"
            :aria-pressed="section === 'sigils'"
            @click="selectSection('sigils')"
          >
            <img src="/sigil-art/plenty_1.webp" alt="" />{{
              tr('Sigil pickups', 'Подобранные сигилы')
            }}
            <b>{{ summary.covered ? summary.sigils + summary.core : '—' }}</b>
          </button>
          <button type="button" :aria-pressed="section === 'reds'" @click="selectSection('reds')">
            <img src="/currency/core_ember.png" alt="" />{{
              tr('Red drops at map clear', 'Красный дроп при зачистке')
            }}
            <b>{{ redRows.length ? redRows.reduce((n, r) => n + r.pickups.redDrops, 0) : '—' }}</b>
          </button>
          <button
            v-for="group in itemGroups"
            :key="group.id"
            type="button"
            :aria-pressed="section === group.id"
            @click="selectSection(group.id)"
          >
            <img
              :src="
                group.id === 'chase'
                  ? './market-art/p_u_dreadcrown.webp'
                  : './currency/forgeheart.png'
              "
              alt=""
            />{{ group.label }}
            <b>{{ group.rows.reduce((s, [, aggregate]) => s + aggregate.quantity, 0) }}</b>
          </button>
          <button
            type="button"
            :aria-pressed="section === 'visits'"
            @click="selectSection('visits')"
          >
            <img src="/ladder-art/rank.svg" alt="" />{{ tr('Visits', 'Посещения разломов') }}
            <b>{{ runs.length }}</b>
          </button>
        </nav>
        <div class="history-content">
          <div v-if="section === 'currency'" class="history-pane">
            <HudDataTable
              sort-id="currency"
              :columns="[
                ['at', 'Exit', 'Выход', timeWidth],
                [
                  'name',
                  coinFilter ? coinName(coinFilter) : 'Currency',
                  coinFilter ? coinName(coinFilter) : 'Валюта',
                ],
                ['zone', 'Location', 'Локация', '35%'],
                ['count', 'Quantity', 'Количество'],
              ]"
              :rows="coinRows.filter((r) => !coinFilter || r.id === coinFilter)"
              initial="at"
              :identify="(r) => r.at + ':' + r.id"
              :value="(r, k) => r[k]"
              ><template #header-name
                ><SearchChoice
                  :model-value="coinFilter"
                  :label="tr('Currency', 'Валюта')"
                  :options="[
                    { value: '', label: tr('All currencies', 'Все валюты') },
                    ...coinOptions,
                  ]"
                  @update:model-value="coinFilter = $event" /></template
              ><template #default="{ row }"
                ><td>
                  <time :title="reportTimeHint(row)">{{ endTime(row) }}</time>
                </td>
                <td>
                  <span class="pickup-item"
                    ><img
                      v-if="coinIcon(row.id)"
                      :src="coinIcon(row.id)"
                      width="18"
                      height="18"
                      alt=""
                    />{{ row.name }}</span
                  >
                </td>
                <td class="map-cell">
                  <button
                    v-if="canJump(row.zone, row.start)"
                    type="button"
                    class="history-location-link"
                    :title="tr('Open visit', 'Открыть забег')"
                    @click="jump(row.start)"
                  >
                    <span
                      v-for="(part, index) in mapLines(row.zone)"
                      :key="index"
                      class="location-part"
                      >{{ index ? ' · ' : '' }}{{ part }}</span
                    >
                  </button>
                  <span v-else>
                    <span
                      v-for="(part, index) in mapLines(row.zone)"
                      :key="index"
                      class="location-part"
                      >{{ index ? ' · ' : '' }}{{ part }}</span
                    >
                  </span>
                </td>
                <td>{{ row.count.toLocaleString(locale) }}</td></template
              ></HudDataTable
            >
          </div>
          <div v-if="section === 'sigils'" class="history-pane">
            <HudDataTable
              v-slot="{ row }"
              sort-id="sigils"
              :columns="[
                ['at', 'Last pickup', 'Подобран', timeWidth],
                ['name', 'Sigil', 'Сигил', '33%'],
                ['zone', 'Location', 'Локация', '32%'],
                ['count', 'Quantity', 'Количество'],
              ]"
              :rows="sigRows"
              initial="count"
              :identify="(r) => r.key"
              :value="(r, k) => r[k]"
              ><td>
                <time :title="reportTimeHint(row)">{{ endTime(row) }}</time>
              </td>
              <td>
                <span class="pickup-item" :title="row.tip" tabindex="0"
                  ><img
                    v-if="sigilIcon(row.name)"
                    :src="sigilIcon(row.name)"
                    width="28"
                    height="28"
                    alt=""
                  /><span
                    >{{ row.name
                    }}<small v-if="row.downside" class="sigil-downside">{{
                      row.downside
                    }}</small></span
                  ></span
                >
              </td>
              <td class="map-cell">
                <button
                  v-if="canJump(row.zone, row.start)"
                  type="button"
                  class="history-location-link"
                  :title="tr('Open visit', 'Открыть забег')"
                  @click="jump(row.start)"
                >
                  <span
                    v-for="(part, index) in mapLines(row.zone)"
                    :key="index"
                    class="location-part"
                    >{{ index ? ' · ' : '' }}{{ part }}</span
                  ></button
                ><span v-else
                  ><span
                    v-for="(part, index) in mapLines(row.zone)"
                    :key="index"
                    class="location-part"
                    >{{ index ? ' · ' : '' }}{{ part }}</span
                  ></span
                >
              </td>
              <td>{{ row.count ?? '—' }}</td></HudDataTable
            >
          </div>
          <div v-if="section === 'reds'" class="history-pane">
            <HudDataTable
              v-if="redRows.length"
              v-slot="{ row }"
              sort-id="reds"
              :columns="[
                ['at', 'Map clear', 'Зачистка', timeWidth],
                visitCols[1],
                ['redDrops', 'Red drops', 'Красный дроп'],
                ['items', 'Item', 'Предмет'],
              ]"
              :rows="redRows"
              initial="at"
              :identify="(r) => r.at"
              :value="visitValue"
              ><td :title="reportTimeHint(row)">{{ endTime(row) }}</td>
              <td class="map-cell">
                <span
                  v-for="(part, index) in mapLines(row.pickups.zone)"
                  :key="index"
                  class="location-part"
                  >{{ index ? ' · ' : '' }}{{ part }}</span
                >
              </td>
              <td>{{ row.pickups.redDrops }}</td>
              <td>
                {{
                  row.pickups.redIds?.map((id) => names.get(id)?.name || id).join(', ') ||
                  (row.pickups.redDrops ? tr('Unknown', 'Неизвестно') : '—')
                }}
              </td></HudDataTable
            >
            <p v-else>{{ tr('No map clear reports', 'Нет отчётов о зачистке') }}</p>
          </div>
          <div
            v-for="group in itemGroups.filter((group) => group.id === section)"
            :key="group.id"
            class="history-pane"
          >
            <HudDataTable
              v-slot="{ row: [id, aggregate] }"
              :sort-id="group.id"
              :columns="columns"
              :rows="group.rows"
              initial="recent"
              :identify="(r) => r[0]"
              :value="itemValue"
              ><td>
                <time :title="reportTimeHint(summary.locations.get(id))">{{
                  endTime(summary.locations.get(id))
                }}</time>
              </td>
              <td>
                <span
                  class="pickup-item"
                  tabindex="0"
                  @mouseenter="showTip($event, id)"
                  @focus="showTip($event, id)"
                  @mouseleave="tip.close()"
                  @blur="tip.close()"
                  ><EntryArt :entry="{ imageSrc: itemIcon(names.get(id)?.base, id) }" />{{
                    names.get(id)?.name || id
                  }}</span
                >
              </td>
              <td class="map-cell">
                <button
                  v-if="canJump(summary.locations.get(id)?.zone, summary.locations.get(id)?.start)"
                  type="button"
                  class="history-location-link"
                  :title="tr('Open visit', 'Открыть забег')"
                  @click="jump(summary.locations.get(id).start)"
                >
                  <span
                    v-for="(part, index) in mapLines(summary.locations.get(id)?.zone)"
                    :key="index"
                    class="location-part"
                    >{{ index ? ' · ' : '' }}{{ part }}</span
                  ></button
                ><span v-else
                  ><span
                    v-for="(part, index) in mapLines(summary.locations.get(id)?.zone)"
                    :key="index"
                    class="location-part"
                    >{{ index ? ' · ' : '' }}{{ part }}</span
                  ></span
                >
              </td>
              <td><SlotPrice :riven="aggregate.rate" /></td>
              <td>{{ aggregate.quantity }}</td>
              <td>
                <SlotPrice :riven="aggregate.value" />
                <small v-if="aggregate.priced < aggregate.quantity" class="history-unpriced">
                  {{ aggregate.quantity - aggregate.priced }} {{ tr('unpriced', 'без оценки') }}
                </small>
              </td>
            </HudDataTable>
          </div>
          <div v-if="section === 'visits'" ref="visitsPanel" class="history-pane">
            <div v-if="adminAnalytics" class="gold-filters">
              <b>{{ tr('Gold', 'Золото') }}</b><button
                v-for="[key, label] in [
                  ['', tr('All', 'Все')],
                  ['assigned', tr('Drop recorded', 'Записан дроп')],
                  ['picked', tr('Pickups only', 'Только подборы')],
                  ['missing', tr('Unknown amount', 'Сумма неизвестна')],
                ]"
                :key="key"
                :aria-pressed="goldFilter === key"
                @click="goldFilter = key"
              >
                {{ label }} <b>{{ key ? goldCoverage[key] : runs.length }}</b>
              </button>
            </div>
            <div class="rows">
              <HudDataTable
                ref="visitTable"
                sort-id="visits"
                :columns="visitCols"
                :rows="visibleVisits"
                :empty-text="tr('No visits match these filters', 'Нет забегов с такими фильтрами')"
                initial="at"
                :identify="(r) => r.at"
                :value="visitValue"
                ><template #default="{ row: r }"
                  ><td
                    :data-exit="r.at"
                    :title="reportTimeHint(r)"
                    :data-highlighted="highlightedExit === r.at || undefined"
                    tabindex="-1"
                  >
                    {{ endTime(r) }}
                  </td>
                  <td class="map-cell">
                    <span
                      v-for="(part, index) in mapLines(r.pickups?.zone)"
                      :key="index"
                      class="location-part"
                      >{{ index ? ' · ' : '' }}{{ part }}</span
                    >
                    <small>{{
                      [
                        riftContent(r.pickups)?.replace(/^the /i, '').toLowerCase() !==
                          mapLabel(r.pickups?.zone)?.replace(/^the /i, '').toLowerCase() &&
                          riftContent(r.pickups),
                        r.pickups?.sector,
                        riftLevels(r.pickups),
                        r.pickups?.quantity != null &&
                          '+' +
                            r.pickups.quantity +
                            '% ' +
                            tr('item quantity', 'количество предметов'),
                      ]
                        .filter(Boolean)
                        .join(' · ')
                    }}</small>
                    <dl
                      v-for="fight in r.pickups?.guardianFights"
                      :key="fight.at + fight.boss"
                      class="guardian-result"
                    >
                      <div>
                        <dt>{{ tr('Guardian DPS', 'DPS по стражу') }}</dt>
                        <dd :title="fight.dps.toLocaleString(locale)">
                          {{
                            fight.dps.toLocaleString(locale, {
                              notation: 'compact',
                              maximumFractionDigits: 1,
                            })
                          }}
                        </dd>
                      </div>
                      <div>
                        <dt>{{ tr('Fight time', 'Время боя') }}</dt>
                        <dd>{{ fight.seconds.toLocaleString(locale) }}&nbsp;{{ tr('s', 'с') }}</dd>
                      </div>
                    </dl>
                    <details v-if="r.pickups?.sigilEffects || r.pickups?.corePressure">
                      <summary>{{ tr('Run bonuses', 'Бонусы захода') }}</summary>
                      <p v-if="r.pickups.sigilEffects">Sigils — {{ r.pickups.sigilEffects }}</p>
                      <p v-if="r.pickups.corePressure">
                        Core — {{ tr('Pressure', 'Давление') }}
                        {{ r.pickups.corePressure.pressure }}, Core-touched ×{{
                          r.pickups.corePressure.touched
                        }}, Reds ×{{ r.pickups.corePressure.reds }}
                      </p>
                    </details>
                  </td>
                  <td>{{ elapsed(r.seconds) }}</td>
                  <td>
                    <button
                      v-if="r.pickups?.atlasNodes?.length"
                      class="atlas-trigger"
                      :aria-expanded="atlasRow === r.at"
                      :aria-label="tr('Atlas passives', 'Пассивки Атласа')"
                      @click="atlasRow = atlasRow === r.at ? null : r.at"
                    >
                      <span aria-hidden="true">◇</span> {{ r.pickups.atlasNodes.length }}
                      <span aria-hidden="true">{{ atlasRow === r.at ? '▴' : '▾' }}</span>
                    </button>
                    <span v-else>{{ visitValue(r, 'atlas') ?? '—' }}</span>
                  </td>
                  <td>
                    <button
                      v-if="r.pickups?.usedSigils?.length || r.pickups?.sigilEffects"
                      class="atlas-trigger"
                      :aria-expanded="sigilRow === r.at"
                      @click="sigilRow = sigilRow === r.at ? null : r.at"
                    >
                      <img src="/sigil-art/plenty_1.webp" width="16" height="16" alt="" />{{
                        visitValue(r, 'used') ?? '—'
                      }}
                      {{ sigilRow === r.at ? '▴' : '▾' }}</button
                    ><span v-else>{{ visitValue(r, 'used') ?? '—' }}</span>
                  </td>
                  <td>
                    {{ visitValue(r, 'coreVariant') ?? '—'
                    }}<small v-if="r.pickups?.corePressure"
                      >{{ tr('Pressure', 'Давление') }} {{ r.pickups.corePressure.pressure }}</small
                    >
                  </td>
                  <td>
                    <button
                      v-if="estimates.get(r)?.lines.length"
                      class="loot-trigger"
                      :aria-expanded="lootRow === r.at"
                      @click="lootRow = lootRow === r.at ? null : r.at"
                    >
                      <SlotPrice :riven="estimates.get(r).value" />
                      {{ lootRow === r.at ? '▴' : '▾' }}</button
                    ><span v-else>—</span
                    ><small v-if="estimates.get(r)?.unknown"
                      >{{ tr('Unpriced', 'Без цены') }} · {{ estimates.get(r).unknown }}</small
                    >
                  </td>
                  <td>
                    <span v-if="visitValue(r, 'gold') != null" class="gold-cell"
                      >{{ r.pickups.goldDropped == null ? '≥ ' : ''
                      }}{{ visitValue(r, 'gold').toLocaleString(locale) }}
                      <img :src="coinIcon('gold')" width="14" height="14" alt="" /></span
                    ><small v-else-if="r.pickups?.goldPiles"
                      >{{ tr('Gold piles', 'Кучки золота') }} · {{ r.pickups.goldPiles }}</small
                    ><small v-else>{{ tr('Amount not logged', 'Сумма не записана') }}</small>
                  </td> </template
                ><template #detail="{ row: r }"
                  ><tr v-if="lootRow === r.at">
                    <td :colspan="visitCols.length" class="atlas-panel">
                      <strong>{{ tr('Loot value', 'Оценка добычи') }}</strong>
                      <div class="loot-lines">
                        <div class="loot-head">
                          <span>{{ tr('Item', 'Предмет') }}</span><span>{{
                            tr('Qty', 'Кол-во')
                          }}</span
                          ><span>{{ tr('Value', 'Стоимость') }} ↓</span>
                        </div>
                        <div v-for="line in lootLines" :key="line.kind + line.id">
                          <component
                            :is="line.market ? 'button' : 'span'"
                            class="loot-name"
                            @click="line.market?.open()"
                            ><img v-if="line.icon" :src="line.icon" alt="" /><span>{{
                              line.label
                            }}</span></component
                          >
                          <span>{{ line.quantity.toLocaleString(locale) }}</span><SlotPrice
                            v-if="line.value !== null"
                            :riven="line.value"
                          /><span v-else class="loot-unpriced">{{
                            tr('Unpriced', 'Без цены')
                          }}</span>
                        </div>
                      </div>
                    </td>
                  </tr>
                  <tr v-if="atlasRow === r.at && r.pickups?.atlasNodes?.length">
                    <td :colspan="visitCols.length" class="atlas-panel">
                      <strong>{{ tr('Atlas bonuses', 'Бонусы Атласа') }}</strong>
                      <div class="atlas-bonuses">
                        <div v-for="mod in atlasTotals(r.pickups.atlasNodes)" :key="mod.key">
                          <span
                            >{{ mod.label }}
                            <small v-if="mod.where !== 'any'">{{ mod.where }}</small></span
                          ><b>{{ mod.value > 0 ? '+' : '' }}{{ mod.value }}{{ mod.unit }}</b>
                        </div>
                      </div>
                      <details>
                        <summary>
                          {{ tr('Allocated passives', 'Взятые пассивки') }} ({{
                            r.pickups.atlasNodes.length
                          }})
                        </summary>
                        <div class="atlas-tags">
                          <span v-for="id in r.pickups.atlasNodes" :key="id">{{
                            runCatalog.nodes[id] || id
                          }}</span>
                        </div>
                      </details>
                      <small
                        >{{ tr('Last recorded', 'Последняя запись') }} ·
                        {{ endTime({ at: r.pickups.atlasAt }) }}</small
                      >
                    </td>
                  </tr>
                  <tr v-if="sigilRow === r.at">
                    <td :colspan="visitCols.length" class="atlas-panel">
                      <template
                        v-for="(breakdown, index) in [sigilBreakdown(r.pickups.usedSigils)]"
                        :key="index"
                      >
                        <strong
                          >{{ tr('Sigils used', 'Использованные сигилы') }} ·
                          {{ visitValue(r, 'used') ?? '—' }}</strong
                        >
                        <div v-for="v in breakdown.variants" :key="v.id" class="sigil-variant">
                          <div>
                            <strong
                              ><img v-if="sigilIcon(v.name)" :src="sigilIcon(v.name)" alt="" />{{
                                v.name
                              }}
                              · T{{ v.tier }}</strong
                            ><small>{{ v.downsides.join(' · ') }}</small>
                          </div>
                          <div v-if="v.total != null" class="sigil-math">
                            <span>{{ v.template.replace('{0}', bonusNumber(v.amount)) }}</span><b
                              >× {{ v.count }}</b
                            ><b
                              >= {{ bonusNumber(v.total)
                              }}{{ v.template.includes('{0}%') ? '%' : '' }}</b
                            >
                          </div>
                          <div v-else class="sigil-math">
                            <span>{{ v.template || '—' }}</span><b>× {{ v.count }}</b>
                          </div>
                        </div>
                        <div v-if="breakdown.totals.size" class="sigil-total">
                          <strong>{{ tr('Combined sigil bonuses', 'Общий бонус сигилов') }}</strong>
                          <div v-for="[effect, total] in breakdown.totals" :key="effect">
                            <b>{{ effect.replace('{0}', bonusNumber(total)) }}</b>
                            <small>{{
                              breakdown.variants
                                .filter((v) => v.template === effect && v.total != null)
                                .map((v) => bonusNumber(v.amount) + ' × ' + v.count)
                                .join(' + ')
                            }}</small>
                          </div>
                        </div>
                        <details v-if="r.pickups.sigilEffects">
                          <summary>
                            {{ tr('Full map modifiers', 'Все модификаторы карты') }}
                          </summary>
                          <p>{{ r.pickups.sigilEffects }}</p>
                        </details>
                      </template>
                    </td>
                  </tr></template
                >
              </HudDataTable>
            </div>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>
<style scoped>
.history-unpriced {
  display: block;
  opacity: 0.8;
}

.gold-filters {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
}
.gold-filters button {
  background: #20323d;
  color: #c5d6dd;
  border: 1px solid #344d59;
  border-radius: 4px;
  padding: 4px 8px;
}
.gold-filters button[aria-pressed='true'] {
  background: #29483f;
  color: #c5f3df;
}
.gold-filters b {
  font-variant-numeric: tabular-nums;
}

.location-part {
  display: inline-block;
  max-width: 100%;
  white-space: pre-wrap;
}
.history-location-link {
  color: #a7e2d0;
  cursor: pointer;
}
.history-location-link .location-part {
  text-decoration: underline;
  text-underline-offset: 3px;
}
.history-location-link:hover {
  color: #d3fff2;
}
.history-location-link:focus-visible {
  outline: 2px solid #91cbbb;
  outline-offset: 2px;
  border-radius: 2px;
}
.history-layout {
  display: grid;
  grid-template-columns: clamp(145px, 18%, 205px) minmax(0, 1fr);
  gap: 12px;
  align-items: start;
}
.history-menu {
  display: grid;
  gap: 3px;
}
.history-menu button {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 8px;
  text-align: left;
  background: #20323d;
  color: inherit;
  border: 1px solid transparent;
  border-radius: 4px;
}
.history-menu button[aria-pressed='true'] {
  border-color: #79baa8;
  background: #294641;
}
.history-menu img {
  width: 16px;
  height: 16px;
  object-fit: contain;
}
.history-menu b {
  margin-left: auto;
  color: #edce95;
}
.history-content {
  min-width: 0;
  overflow-x: auto;
}
.history-pane .rows :deep(table.hud-data-table) {
  min-width: 790px;
}
.history-pane .rows :deep(table.hud-data-table thead th) {
  padding: 0;
  vertical-align: middle;
}
.history-pane .rows :deep(thead th > button) {
  box-sizing: border-box;
  padding: 5px 6px;
  white-space: nowrap;
}
.history-pane :deep(table) {
  margin: 0;
}
.history-pane :deep(td.map-cell),
.history-pane :deep(th.map-cell),
.history-pane :deep(td.map-cell button) {
  text-align: left;
}
@media (max-width: 700px) {
  .history-layout {
    grid-template-columns: 1fr;
  }
  .history-menu {
    grid-template-columns: repeat(auto-fit, minmax(125px, 1fr));
  }
}

.rows :deep(tr:has(> td[data-highlighted])) {
  background: #294c4c;
}
.rows :deep(tr:has(> td[data-highlighted]) > td) {
  background: transparent;
  box-shadow:
    inset 0 1px #78b9ad,
    inset 0 -1px #78b9ad;
}
.rows :deep(tr:has(> td[data-highlighted]) > td:first-child) {
  box-shadow:
    inset 3px 0 #9ae3cc,
    inset 0 1px #78b9ad,
    inset 0 -1px #78b9ad;
}
.gold-cell {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  white-space: nowrap;
}
.rows .gold-cell img,
.rows .atlas-trigger img {
  position: static;
  display: inline-block;
  float: none;
  margin: 0;
  flex: none;
}
.rows .atlas-trigger,
.rows td:nth-child(3),
.rows td:nth-child(7) small {
  white-space: nowrap;
  overflow-wrap: normal;
}
.atlas-trigger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 8px;
  border: 1px solid #536a73;
  background: #223741;
  color: #bbebdc;
  border-radius: 3px;
  cursor: pointer;
}
.rows .loot-trigger {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 0;
  background: transparent;
  border: 0;
  color: inherit;
  cursor: pointer;
}
.loot-trigger:hover,
.loot-trigger:focus-visible {
  text-decoration: underline;
}
.atlas-trigger[aria-expanded='true'],
.atlas-trigger:hover {
  background: #304c51;
}
.rows .atlas-panel {
  text-align: left;
  padding: 12px;
  background: #142530;
  border-left: 2px solid #85c9b3;
}
.atlas-bonuses {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
  gap: 4px 14px;
  margin: 6px 0;
}
.atlas-bonuses > div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 6px;
  background: #21343e;
  gap: 6px;
}
.history-content {
  container-type: inline-size;
}
.loot-lines {
  width: min(100%, calc(100cqw - 30px), 48rem);
  margin-top: 6px;
}
.loot-lines > div {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 5.2em 6.8em;
  gap: 8px;
  align-items: center;
  padding: 4px 0;
  border-bottom: 1px solid #2a404b;
}
.loot-lines > div > :nth-child(n + 2) {
  justify-self: end;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.loot-head,
.loot-unpriced {
  color: #a4b8c2;
}
.loot-head {
  font-size: 0.9em;
}
.loot-lines .loot-name {
  justify-self: start;
  padding: 0;
}
.loot-name {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  overflow-wrap: anywhere;
  text-align: left;
}
button.loot-name {
  color: #a7e2d0;
  text-decoration: underline;
  background: transparent;
  border: 0;
  cursor: pointer;
}
.loot-name img {
  width: 22px;
  height: 22px;
  object-fit: contain;
  flex: none;
}
.atlas-bonuses b {
  color: #eed099;
}
.atlas-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin: 6px 0;
}
.atlas-tags span {
  padding: 2px 6px;
  background: #263b47;
}

.content-filters {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin: 10px 0;
}
.sigil-variant,
.sigil-total,
.sigil-math,
.sigil-variant strong {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.sigil-variant,
.sigil-total {
  justify-content: space-between;
  padding: 6px 8px;
  border-top: 1px solid #344955;
}
.sigil-variant small {
  display: block;
  color: #a8b8c2;
}
.sigil-variant strong img {
  width: 20px;
  height: 20px;
}
.sigil-math b {
  white-space: nowrap;
}
.sigil-math b:last-child,
.sigil-total b {
  color: #ebc785;
}
.sigil-total {
  display: grid;
  justify-content: start;
  gap: 4px;
  padding: 10px;
  border-left: 2px solid #8cc9ba;
  background: #233640;
}
.rift-history {
  background: #192932;
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-corner);
  padding: 12px;
  margin: 12px 0;
  color: #e3edf0;
  font-variant-numeric: tabular-nums;
}
header,
.periods,
.loot,
li {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
header {
  justify-content: space-between;
}
h2 {
  margin: 0;
}
.periods {
  gap: 2px;
}
.periods button {
  padding: 4px 8px;
}
.periods button[aria-pressed='true'] {
  color: #102825;
  background: #9bd7c5;
}
.metrics {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
  gap: 5px;
  margin: 10px 0;
}
.metrics div {
  display: grid;
  gap: 3px;
  background: #20333e;
  border-top: 2px solid #95cbbb;
  padding: 8px;
}
.metrics b {
  font-size: 1.35em;
}
.metrics small,
.loot small {
  color: #b4c8d3;
}
.loot span {
  background: #233640;
  padding: 3px 7px;
}
.loot b {
  color: #edce95;
}
details {
  border-top: 1px solid #344955;
  margin-top: 3px;
}
details[open]:has(> .hud-section-summary) + details {
  margin-top: 12px;
}
.content-filters {
  padding: 8px 10px;
  background: #16252e;
  align-items: end;
}
.rows td details summary {
  display: flex;
  min-height: 0;
  gap: 6px;
}
.pickup-item {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: help;
  overflow-wrap: anywhere;
}
.sigil-downside {
  display: block;
  margin-top: 2px;
  color: var(--muted);
}
.pickup-item :deep(.entry-art) {
  width: 28px;
  height: 28px;
}
.guardian-result {
  display: grid;
  gap: 2px;
  margin: 6px 0 0;
  padding-top: 4px;
  border-top: 1px solid #354752;
  font-size: 12px;
}
.guardian-result > div {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 2px 8px;
}
.guardian-result dt {
  color: #afc1cb;
}
.guardian-result dd {
  margin: 0;
  color: #e4eee9;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
</style>
