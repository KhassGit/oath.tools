<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { coinIcon, coinName } from './marketArt';
import {
  fetchMarketWaybackIndex,
  fetchMarketWaybackSnapshot,
  formatMarketWaybackTime,
} from './marketWayback.mjs';

const props = defineProps({
  league: { type: String, required: true },
  initialCapture: { type: String, default: '' },
  marketName: { type: String, default: '' },
  locale: { type: String, required: true },
  itemName: { type: Function, required: true },
});
const ru = computed(() => props.locale === 'ru');
const tr = (en, localized) => (ru.value ? localized : en);
const status = ref('loading'),
  entries = ref([]),
  selected = ref(''),
  data = ref(null);
const page = ref(0),
  search = ref('');
const latest = computed(() => entries.value[0]);
const recent = computed(() =>
  entries.value
    .slice(1)
    .filter((entry) => Date.parse(latest.value.time) - Date.parse(entry.time) < 48 * 3600000),
);
const daily = computed(() => entries.value.slice(1 + recent.value.length));
let request = 0;

async function refresh() {
  const id = ++request;
  status.value = 'loading';
  data.value = null;
  selected.value = '';
  try {
    const next = await fetchMarketWaybackIndex(props.league);
    if (id !== request) return;
    entries.value = next;
    status.value = next.length ? 'ready' : 'missing';
    if (props.initialCapture) void openLinkedCapture(props.initialCapture);
  } catch {
    if (id === request) status.value = 'error';
  }
}
async function show() {
  const id = ++request;
  const entry = entries.value.find((entry) => entry.key === selected.value);
  data.value = null;
  page.value = 0;
  if (!entry) {
    status.value = 'ready';
    return;
  }
  status.value = 'loading';
  try {
    const next = await fetchMarketWaybackSnapshot(props.league, entry);
    if (id !== request) return;
    data.value = next;
    status.value = next ? 'ready' : 'expired';
  } catch {
    if (id === request) status.value = 'error';
  }
}
function openLinkedCapture(key) {
  if (!key || (!entries.value.length && status.value === 'loading')) return;
  if (!entries.value.some((entry) => entry.key === key)) {
    selected.value = '';
    data.value = null;
    status.value = 'expired';
    return;
  }
  selected.value = key;
  void show();
}
watch(() => props.initialCapture, openLinkedCapture);
const shareRoute = computed(() => ({
  section: 'market',
  league: props.league,
  view: 'wayback',
  ...(selected.value ? { snapshot: selected.value } : {}),
}));
defineExpose({ shareRoute });

const rows = computed(() => {
  const query = search.value.trim().toLocaleLowerCase();
  return (data.value?.rows ?? []).filter((row) =>
    [props.itemName(row), row[0], row[1]].some((value) =>
      String(value ?? '')
        .toLocaleLowerCase()
        .includes(query),
    ),
  );
});
watch(search, () => {
  page.value = 0;
});
onMounted(refresh);
</script>

<template>
  <div class="history-observations">
    <h1>{{ tr('Market Wayback', 'История лотов рынка') }}</h1>
    <p>
      {{ marketName || league }} ·
      {{
        tr(
          'Archived asking prices, not active offers or confirmed sales.',
          'Архив выставленных цен, не активные лоты и не подтверждённые продажи.',
        )
      }}
    </p>
    <p>
      <a
        href="https://playbrokenoath.com/api#market-read-only"
        target="_blank"
        rel="noopener noreferrer"
      >
        {{ tr('Data: Broken Oath public API', 'Данные: публичный API Broken Oath') }}
      </a>
    </p>
    <p>
      {{
        tr(
          'Choose an hourly observation from the last 48 hours or one per UTC day for older dates.',
          'Выбери почасовой снимок за последние 48 часов или один снимок на день за более раннюю дату.',
        )
      }}
    </p>
    <label v-if="entries.length">
      {{ tr('Snapshot (UTC)', 'Снимок (UTC)') }}
      <select v-model="selected" :aria-label="tr('Snapshot (UTC)', 'Снимок (UTC)')" @change="show">
        <option value="">{{ tr('Choose time', 'Выбрать время') }}</option>
        <option v-if="latest" :value="latest.key">
          {{ tr('Latest', 'Последний') }} · {{ formatMarketWaybackTime(latest.time) }} ·
          {{ latest.count }}
        </option>
        <optgroup v-if="recent.length" :label="tr('Recent hours', 'Последние часы')">
          <option v-for="entry in recent" :key="entry.key" :value="entry.key">
            {{ formatMarketWaybackTime(entry.time) }} · {{ entry.count }}
          </option>
        </optgroup>
        <optgroup v-if="daily.length" :label="tr('Daily observations', 'Снимки по дням')">
          <option v-for="entry in daily" :key="entry.key" :value="entry.key">
            {{ formatMarketWaybackTime(entry.time) }} · {{ entry.count }}
          </option>
        </optgroup>
      </select>
    </label>
    <p v-if="status === 'loading'" role="status">
      {{ tr('Loading observations…', 'Загрузка снимков…') }}
    </p>
    <p v-else-if="status === 'missing'" role="status">
      {{ tr('No lot snapshots for this league yet.', 'Для этой лиги пока нет снимков лотов.') }}
    </p>
    <p v-else-if="status === 'expired'" role="status">
      {{ tr('This snapshot is no longer available.', 'Этот снимок больше недоступен.') }}
    </p>
    <p v-else-if="status === 'error'" role="status">
      {{ tr('Could not load market observations.', 'Не удалось загрузить снимки рынка.') }}
    </p>
    <button v-if="['missing', 'expired', 'error'].includes(status)" @click="refresh">
      {{ tr('Refresh dates', 'Обновить список дат') }}
    </button>
    <template v-if="data">
      <p v-if="data.capped || data.omitted" role="status">
        {{
          tr(
            'Partial snapshot. Listings not recorded here cannot be inferred.',
            'Неполный снимок. По нему нельзя судить о лотах, которых здесь нет.',
          )
        }}
      </p>
      <label>
        {{ tr('Item', 'Предмет') }}
        <input
          v-model="search"
          type="search"
          :placeholder="tr('Search by name', 'Поиск по названию')"
        />
      </label>
      <p v-if="!rows.length">
        {{ tr('No matching archived asks.', 'В снимке нет подходящих лотов.') }}
      </p>
      <table v-else>
        <thead>
          <tr>
            <th>{{ tr('Item', 'Предмет') }}</th>
            <th>ilvl</th>
            <th>×</th>
            <th>{{ tr('Listed (UTC)', 'Выставлен (UTC)') }}</th>
            <th>{{ tr('Asking price (lot)', 'Запрошенная цена (за лот)') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, i) in rows.slice(page * 50, (page + 1) * 50)" :key="i">
            <td>
              {{ itemName(row) || row[1] || row[0] }} <small>{{ row[2] }}</small>
            </td>
            <td>{{ row[5] ?? '—' }}</td>
            <td>{{ row[4] }}</td>
            <td>
              <time v-if="row[6]" :datetime="row[6]">{{
                formatMarketWaybackTime(row[6])
              }}</time><span v-else>—</span>
            </td>
            <td>
              <span v-for="(amount, coin) in row[7]" :key="coin" class="price">
                {{ amount.toLocaleString(locale) }}
                <img :src="coinIcon(coin)" :alt="coinName(coin)" :title="coinName(coin)" />
              </span>
            </td>
          </tr>
        </tbody>
      </table>
      <nav v-if="rows.length > 50">
        <button :disabled="page === 0" @click="page--">{{ tr('Previous', 'Назад') }}</button>
        {{ page + 1 }} / {{ Math.ceil(rows.length / 50) }}
        <button :disabled="(page + 1) * 50 >= rows.length" @click="page++">
          {{ tr('Next', 'Дальше') }}
        </button>
      </nav>
    </template>
  </div>
</template>

<style scoped>
.history-observations {
  padding-bottom: 1rem;
}
.history-observations label,
.history-observations nav {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  margin-block: 0.6rem;
}
.history-observations table {
  width: 100%;
}
.price {
  display: inline-flex;
  gap: 0.2rem;
  margin-right: 0.6rem;
  align-items: center;
}
.price img {
  width: 16px;
  height: 16px;
  object-fit: contain;
}
</style>
