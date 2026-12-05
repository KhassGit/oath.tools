<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { localTime } from './localTime.mjs';
import { coinIcon, coinName } from './marketArt';
import { fetchMarketWaybackIndex, fetchMarketWaybackSnapshot } from './marketWayback.mjs';

const props = defineProps({
  league: { type: String, required: true },
  marketName: { type: String, default: '' },
  locale: { type: String, required: true },
  itemName: { type: Function, required: true },
});
const ru = computed(() => props.locale === 'ru');
const tr = (en, localized) => (ru.value ? localized : en);
const formatTime = (time) => localTime(time, props.locale);
const status = ref('loading'),
  entries = ref([]),
  selected = ref(''),
  data = ref(null);
const page = ref(0),
  search = ref('');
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
          'Select an observed hour. Older price charts do not contain individual lots.',
          'Выбери время снимка. В старых графиках цен отдельных лотов нет.',
        )
      }}
    </p>
    <label v-if="entries.length">
      {{ tr('Snapshot', 'Снимок') }}
      <select v-model="selected" :aria-label="tr('Snapshot', 'Снимок')" @change="show">
        <option value="">{{ tr('Choose time', 'Выбрать время') }}</option>
        <option v-for="entry in entries" :key="entry.key" :value="entry.key">
          {{ formatTime(entry.time) }} · {{ entry.count }}
        </option>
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
            <th>{{ tr('Listed', 'Выставлен') }}</th>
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
              <time v-if="row[6]" :datetime="row[6]">{{ formatTime(row[6]) }}</time><span v-else
                >—</span
              >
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
