<script setup>
import ItemArtwork from './ItemArtwork.vue';
defineOptions({ name: 'MarketEconomy' });
import { localTime } from './localTime.mjs';
import './marketMods.css';
import LeaguePicker from './LeaguePicker.vue';
import Bookmark from './Bookmark.vue';
import PageLoading from './PageLoading.vue';
import AffixBadge from './AffixBadge.vue';
import WindowActions from './WindowActions.vue';
import WindowGlyph from './WindowGlyph.vue';
import SectionNav from './SectionNav.vue';
import Dashboard from './Dashboard.vue';
import PersonalStats from './personal/PersonalStats.vue';
import UpdateBanner from './UpdateBanner.vue';
import MarketModifierStatus from './MarketModifierStatus.vue';
import { marketModifierPreview } from './marketModifierPreview.mjs';
import cubeItems from './guides/cubeItems.json';
import uniqueDrops from './uniqueDrops.json';
import SearchChoice from './SearchChoice.vue';
import { comparePriceBaskets, inSilver, unitPriceEntries } from './exchange';
import UniqueFacts from './guides/UniqueFacts.vue';
import { uniquePages } from './guides/craftingDatabase.js';
import MarketDropInfo from './MarketDropInfo.vue';
import MarketItemCard from './MarketItemCard.vue';
import { exactNoOfferMatch, quoteAbsenceLabel } from './marketCatalogMatch.mjs';
import { useListingAge } from './useListingAge.js';
import RecentMarketOffers from './RecentMarketOffers.vue';
import {
  historyWithLiveMarket,
  marketItemQuote,
  marketObservationTime,
  selectMarketSnapshot,
} from './marketSnapshot.mjs';
import { detailTrendPoints } from './pricecheck/trendSeries.mjs';
import MarketSparkline from './MarketSparkline.vue';
import { dailyMarketChart, dailyMarketPeriod, dailyMedianChange } from './marketDailyChart.mjs';
import PriceEquivalent from './PriceEquivalent.vue';
import {
  nextTick,
  provide,
  ref,
  computed,
  onMounted,
  onUnmounted,
  shallowRef,
  watch,
  watchEffect,
} from 'vue';
import { locale, t } from './locale';
import { historyPeriod, loadHistory, marketArchiveState, medianChange } from './history';
import CurrencyHelp from './CurrencyHelp.vue';
import { database as wiki, dropSourcePages } from './guides/craftingDatabase.js';
const wikiSections = {
  'Дроп боссов': 'boss-drops',
  Ядро: 'core',
  'Древние катакомбы': 'catacomb-destinations',
  'Миры гномов': 'gnomes',
  'Пустыня тундры': 'tundra',
  Oathborn: 'oathborn',
  'Общий пул выпадения': 'world',
};
const guideEntry = ref(null);
const profileArticle = ref(null);
function openProfileArticle(article) {
  profileArticle.value = article;
  openCurrencyRecipe(article);
}

function openCurrencyRecipe(guide) {
  guideEntry.value = guide;
  hover.value = null;
  tab.value = 'guides';
}
import { gameEntries } from './guides/gameIndex';
const baseArticles = new Map(
  gameEntries.filter((e) => e.category === 'bases').map((e) => [e.id, e]),
);
import CraftGuides from './CraftGuides.vue';
import Ladder from './Ladder.vue';
import { selectGearMarket } from './pricecheck/useLadderValues.mjs';
import LeagueUsage from './LeagueUsage.vue';
import Settings from './Settings.vue';
import { itemIcon, coinIcon, coinName, currencyList } from './marketArt';
const listingAge = useListingAge();
const updateState = ref({ message: 'Проверить GitHub', action: 'check' });

const hover = ref(null),
  tab = ref('home'),
  worn = ref(''),
  appraisal = ref(null);
watch(
  [tab, locale],
  () => {
    document.title =
      t({ home: 'Главная', ladder: 'Ладдер', guides: 'Вики', hud: 'HUD' }[tab.value] || 'Рынок') +
      ' · oath.tools';
  },
  { immediate: true },
);
watch(tab, (section) => {
  if (section !== 'guides') profileArticle.value = null;
});
let closeTimer, openPreviewTimer;
function hold() {
  clearTimeout(closeTimer);
}
function leave() {
  clearTimeout(openPreviewTimer);
  hold();
  closeTimer = setTimeout(() => (hover.value = null), 260);
}
function navigate(id) {
  fromFavorites.value = false;
  hover.value = null;
  if (id === 'home' || (id === 'market' && category.value !== 'Дроп боссов')) tab.value = id;
  else fromDashboard(id);
}
const targetVisit = ref(null);
function openHomeShortcut(id, at) {
  window.oath.usageAction();
  fromDashboard(id, at);
}
function fromDashboard(id, at) {
  targetVisit.value = id === 'visit' ? at : null;
  if (id === 'visit') {
    tab.value = 'hud';
    return;
  }
  if (id === 'favorites') return window.oath.control('show-favorites');
  if (id === 'search') return startTrade();
  if (id === 'ladder') return goLadder();
  if (id === 'game-patches')
    return openCurrencyRecipe({ bookmark: { mode: 'database', category: 'patchNotes' } });
  if (id === 'guides' || id === 'hud') {
    guideEntry.value =
      id === 'guides' && activeSection.value === 'game-patches'
        ? { bookmark: { mode: 'database' } }
        : null;
    tab.value = id;
    return;
  }
  back();
  resetFilters();
  category.value = {
    market: 'Все предметы',
    currency: 'Валюты',
    bosses: 'Дроп боссов',
    stats: 'personal',
  }[id];
  tab.value = 'market';
}
const ladderLink = ref(null);
function linkedBuilds(link) {
  if (link.from) guideEntry.value = link.from;
  goLadder(link.unique || '');
  ladderLink.value = link;
}
function goLadder(uid = '') {
  ladderLink.value = null;
  hover.value = null;
  worn.value = uid;
  tab.value = 'ladder';
}

function preview(row, e, lot = null) {
  clearTimeout(openPreviewTimer);
  showPreview(row, e.currentTarget, lot);
}
function hoverIdentity(row, event) {
  clearTimeout(openPreviewTimer);
  const target = event.currentTarget;
  openPreviewTimer = setTimeout(() => {
    if (target.isConnected) showPreview(row, target);
  }, 180);
}
function showPreview(row, target, lot = null) {
  hold();
  const rect = target.getBoundingClientRect();
  hover.value = {
    row,
    lot,
    x: rect.right + 8,
    y: rect.top,
  };
}
const tipElement = ref(null);
const dropInfo = computed(() => uniqueDrops[hover.value?.row[1]]);
watchEffect(
  (onCleanup) => {
    const el = tipElement.value,
      anchor = hover.value;
    if (!el || !anchor) return;
    function place() {
      const clamp = (v, size, limit) => Math.max(8, Math.min(v, limit - size - 8));
      el.style.left = clamp(anchor.x, el.offsetWidth, window.innerWidth) + 'px';
      el.style.top = clamp(anchor.y, el.offsetHeight, window.innerHeight) + 'px';
    }
    const observer = new ResizeObserver(place);
    observer.observe(el);
    window.addEventListener('resize', place);
    place();
    onCleanup(() => {
      observer.disconnect();
      window.removeEventListener('resize', place);
    });
  },
  { flush: 'post' },
);
const sample = computed(() => {
  const r = hover.value?.row;
  return r && catalog.value.samples?.[[r[0], r[1], r[2], r[4]].join('|')];
});
const detail = ref(null),
  lots = ref(null),
  lotPage = ref(0);
function requestLots() {
  if (detail.value) {
    const [base, uid, rarity] = detail.value;
    window.oath.lots({ base, uid, rarity });
  }
}
const uniqueIndex = computed(
  () =>
    new Map(
      Object.entries(catalog.value.uniques)
        .filter(([uid]) => !uid.endsWith('_primal'))
        .map(([uid, [name, base]]) => [name, [base, uid]]),
    ),
);
function openWikiUnique([base, uid, rarity = 'Unique', , quoteCurrency], article) {
  guideEntry.value = article;
  category.value = uid ? 'Уники' : 'Все предметы';
  tab.value = 'market';
  const matches = current.value.filter((row) =>
    uid
      ? row[1] === uid
      : row[0]?.toLowerCase() === base?.toLowerCase() &&
        !row[1] &&
        row[2]?.toLowerCase() === rarity?.toLowerCase(),
  );
  openLots(
    matches.find((row) => row[4] === (quoteCurrency || currency.value)) ||
      matches[0] || [base, uid, rarity, '', currency.value],
  );
}
provide('rift-market-item', (kind, id) => {
  const unique = kind === 'items' && catalog.value.uniques[id];
  const base = unique ? unique[1] : kind === 'coins' ? 'matpack_' + id : id;
  const row = current.value.find((r) =>
    unique ? r[1] === id : !r[1] && (r[0] === base || catalog.value.bases[r[0]] === id),
  );
  if (!row && !unique && !catalog.value.bases[base]) return null;
  const target = row || [base, unique ? id : '', unique ? 'Unique' : ''];
  return {
    name: unique?.[0] || catalog.value.bases[target[0]] || id,
    open: () => openWikiUnique(target),
  };
});
const marketSection = ref(null);
const returnButton = ref(null);
let listOrigin = null;
function openListItem(row) {
  openLots(row);
  listOrigin = {
    key: key(row),
    category: category.value,
    top: marketSection.value.scrollTop,
    left: marketSection.value.scrollLeft,
  };
  nextTick(() => {
    if (!returnButton.value) return;
    marketSection.value.scrollTo(0, 0);
    returnButton.value.focus({ preventScroll: true });
  });
}
function returnToList() {
  const prior = trail.at(-1);
  if (prior?.[0] === 'market' && prior[1] === category.value && !prior[2]) {
    trail.pop();
    restoring = true;
  }
  restoreList();
}
function restoreList() {
  const origin = listOrigin;
  back();
  if (origin?.category !== category.value) return;
  nextTick(() => {
    const section = marketSection.value;
    if (!section) return;
    section.scrollTo(origin.left, origin.top);
    section
      .querySelector('[data-market-key="' + CSS.escape(origin.key) + '"] .identity')
      ?.focus({ preventScroll: true });
  });
}
function openLots(row) {
  clearTimeout(openPreviewTimer);
  listOrigin = null;
  detail.value = row;
  lots.value = null;
  lotPage.value = 0;
  hover.value = null;
  requestLots();
}
function back() {
  listOrigin = null;
  detail.value = null;
  hover.value = null;
}
function lotPrice(lot) {
  return inSilver(lot.prices, lot.count, catalog.value.exchange) ?? Infinity;
}
const ordered = computed(() =>
  [...(lots.value?.listings || [])].sort(
    (a, b) =>
      lotPrice(a) - lotPrice(b) || comparePriceBaskets(a.prices, a.count, b.prices, b.count),
  ),
);
const showUnquoted = ref(false);
const exchangeCoins = computed(() => currencyList(Object.keys(currencyBook.value || {})));
const hasQuote = (c) => {
  const v = currencyBook.value?.[c];
  return v?.rate != null || v?.goldAsk != null;
};
const anyQuotes = computed(() => exchangeCoins.value.some(hasQuote));
const startTrade = () => window.oath.control('trade-search');
const closeMarket = () => window.close();
const data = shallowRef({}),
  catalog = ref({ bases: {}, uniques: {} }),
  error = ref(false),
  loading = ref(false);
const dropQuery = ref('');
function matchesDrop(row) {
  const words = dropQuery.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const drop = uniqueDrops[row[1]];
  if (!drop) return false;
  const text = [
    ...drop.sources,
    drop.favoured?.zone,
    drop.pool,
    drop.pool === 'World' ? t('Общий пул выпадения') : '',
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return words.every((w) => text.includes(w));
}
function resetFilters() {
  query.value = '';
  modQuery.value = '';
  dropQuery.value = '';
  slot.value = '';
  focus.value = null;
  currency.value = 'gloomsilver';
  min.value = 0;
  days.value = 1;
  low.value = true;
  sort.value = 5;
  descending.value = true;
  page.value = 0;
}
const activeSection = computed(() => {
  if (tab.value === 'guides' && guidePanel.value?.patchVisible) return 'game-patches';
  if (tab.value === 'market' && category.value === 'Дроп боссов') return 'bosses';
  return tab.value;
});
const category = ref('Все предметы'),
  query = ref(''),
  currency = ref('gloomsilver'),
  slot = ref(''),
  min = ref(0),
  days = ref(1),
  sort = ref(5),
  descending = ref(true),
  page = ref(0);
const categories = ['Все предметы', 'Валюты', 'Руны', 'Уники', 'Идолы', 'Прочее'];
const categoryIcons = {
  'Дроп боссов': 'mechanics/boss.webp',
  Ядро: 'mechanics/core.webp',
  'Древние катакомбы': 'mechanics/catacombs.webp',
  'Миры гномов': 'mechanics/gnomes.webp',
  'Пустыня тундры': 'mechanics/tundra.webp',
  Oathborn: 'mechanics/oathborn.webp',
  'Общий пул выпадения': 'mechanics/world.webp',
  'Все предметы': 'currency/gold.png',
  Валюты: 'currency/gloomsilver.png',
  Руны: 'market-art/i_rune_othala_r64.webp',
  Уники: 'market-art/p_u_dreadcrown.webp',
  Идолы: 'market-art/i_idol_pebble.webp',
  Прочее: 'currency/forgeheart.png',
  'Уникальное оружие': 'market-art/i_wpn_u_overclock_coil.webp',
  'Уникальная броня': 'market-art/p_u_aftershock_greaves.webp',
  'Уникальные украшения': 'market-art/i_jwl_rune_ring.webp',
  'Вторая рука': 'market-art/i_wpn_kite_shield.webp',
};
const guidePanel = ref(null),
  ladderPanel = ref(null);
const trail = [];
const route = computed(() => [
  tab.value,
  tab.value === 'market' ? category.value : null,
  tab.value === 'market' ? detail.value : null,
]);
watch(
  route,
  ([section, , item], previous) => {
    const view = section === 'market' && item ? 'item-detail' : section;
    if (!previous || previous[0] !== section || section === 'market') window.oath.usageView(view);
  },
  { immediate: true },
);
let restoring = false;
watch(route, (next, previous) => {
  if (!restoring && next.some((part, i) => part !== previous[i])) {
    trail.push(previous);
    if (trail.length > 100) trail.shift();
  }
  restoring = false;
});
const { current: selectedLeague, marketLeague } = window.oath.leagueState();
const marketName = marketLeague?.displayName || marketLeague?.name;
const referenceMarket = marketLeague?.id !== selectedLeague.id ? marketName : undefined;
const refreshTime = ref(Date.now());
const currencySnapshot = computed(() =>
  selectMarketSnapshot(catalog.value, undefined, marketLeague?.id, refreshTime.value),
);
const currencyBook = computed(() => (currencySnapshot.value ? catalog.value.exchange : undefined));
const fromFavorites = ref(false);
function previousPage() {
  if (fromFavorites.value) {
    fromFavorites.value = false;
    window.oath.control('show-favorites');
    return;
  }
  if (
    tab.value === 'guides' &&
    !(profileArticle.value && guidePanel.value?.atEntry(profileArticle.value)) &&
    guidePanel.value?.stepBack()
  )
    return;
  if (tab.value === 'ladder' && ladderPanel.value?.stepBack()) return;
  const [section, cat, item] = trail.pop() || ['home'];
  restoring = true;
  hover.value = null;
  tab.value = section;
  if (section === 'market') {
    category.value = cat;
    if (item) openLots(item);
    else restoreList();
  }
}
const dates = computed(() =>
  Object.keys(data.value)
    .filter((date) => Number.isFinite(marketObservationTime(date, refreshTime.value)))
    .sort(),
);
const last = computed(() => dates.value.at(-1));
const quoteSnapshot = computed(() =>
  selectMarketSnapshot(catalog.value, data.value[last.value], marketLeague?.id, refreshTime.value),
);
const ladderMarket = computed(() =>
  !marketLeague || archived.value
    ? null
    : selectGearMarket(quoteSnapshot.value, data.value, catalog.value.exchange, refreshTime.value),
);
const current = computed(() => quoteSnapshot.value?.rows ?? []);
const detailQuote = computed(() => marketItemQuote(quoteSnapshot.value, detail.value));
const dayNumber = (k) => Date.parse(k) / 86400000;
const archived = computed(() => Date.parse(marketLeague?.end) <= refreshTime.value);
const archiveState = computed(() =>
  marketArchiveState(last.value, refreshTime.value, archived.value),
);
const chartSource = computed(() =>
  historyWithLiveMarket(
    data.value,
    archived.value ? null : catalog.value,
    marketLeague?.id,
    refreshTime.value,
  ),
);
const chartNow = computed(() =>
  Math.max(refreshTime.value, Date.parse(chartSource.value.live?.time) || 0),
);
const chartDates = computed(() =>
  Object.keys(chartSource.value.history)
    .filter((date) => Number.isFinite(marketObservationTime(date, chartNow.value)))
    .sort(),
);
const period = computed(() =>
  historyPeriod(chartDates.value, days.value, chartNow.value, archived.value),
);
const key = (r) => JSON.stringify(r.slice(0, 5));
function historyFor(dates, includeUnusable = false) {
  const result = new Map();
  for (const day of dates) {
    const snapshot = chartSource.value.history[day];
    for (const row of includeUnusable ? [...snapshot.unusable, ...snapshot.rows] : snapshot.rows) {
      const id = key(row);
      if (!result.has(id)) result.set(id, []);
      result
        .get(id)
        .push([
          dayNumber(day),
          row[5],
          row[6],
          row[7],
          { sourceTime: snapshot.sourceTime, live: snapshot.live, capped: snapshot.capped },
        ]);
    }
  }
  return result;
}
const history = computed(() => historyFor(period.value));
const dailyCharts = computed(() => days.value > 1);
const dailyDates = computed(() =>
  dailyCharts.value
    ? dailyMarketPeriod(chartDates.value, days.value, chartNow.value, archived.value)
    : [],
);
const chartHistory = computed(() =>
  dailyCharts.value ? historyFor(dailyDates.value, true) : history.value,
);
function chartPoints(points) {
  return dailyCharts.value
    ? dailyMarketChart(
        dailyDates.value,
        points ?? [],
        (date) => ({
          sourceTime: chartSource.value.history[date].sourceTime,
          capped: chartSource.value.history[date].capped,
          live: chartSource.value.history[date].live,
        }),
        archived.value ? undefined : chartNow.value,
      )
    : points;
}
const detailPoints = computed(() => {
  const rows = detailTrendPoints(chartHistory.value, detail.value) ?? [];
  const live = chartSource.value.live;
  const time = dayNumber(live?.time);
  if (!detail.value?.[2] || live?.capped !== false || rows.some((point) => point[0] === time))
    return chartPoints(rows);
  return chartPoints([
    ...rows,
    [time, null, null, 0, { sourceTime: live.sourceTime, live: true, state: 'empty' }],
  ]);
});
const currencyHistory = computed(() => {
  const observations = new Map(
    dates.value.map((date) => [Date.parse(date), data.value[date].exchange || {}]),
  );
  const live = Date.parse(currencySnapshot.value?.time);
  if (Number.isFinite(live) && currencyBook.value) {
    const rates = { ...observations.get(live) };
    for (const [coin, quote] of Object.entries(currencyBook.value)) {
      if (Number.isFinite(quote?.rate) && quote.rate > 0) rates[coin] = quote.rate;
    }
    observations.set(live, rates);
  }
  const times = [...observations.keys()].sort((a, b) => a - b);
  const end = archived.value ? times.at(-1) : refreshTime.value;
  const cutoff = end - 86400000;
  const result = {};
  for (const time of times) {
    if (time <= cutoff || time > end) continue;
    for (const [coin, rate] of Object.entries(observations.get(time))) {
      if (rate > 0) (result[coin] ||= []).push([time / 86400000, rate]);
    }
  }
  return result;
});
const runeItems = cubeItems.runes.map(({ name }) => ({
  id: 'rune_' + name.toLowerCase(),
  name,
  slot: '',
}));
const runeBases = new Set(['dwarven_rune', ...runeItems.map(({ id }) => id)]);
function group(r) {
  return r[1] ? 'Уники' : runeBases.has(r[0]) ? 'Руны' : r[0].includes('idol') ? 'Идолы' : 'Прочее';
}
const marketUniqueReference = new Map(cubeItems.uniques.map((item) => [item.id, item]));
const marketUniqueNames = new Map(cubeItems.uniques.map(({ id, name }) => [id, name]));
function name(r) {
  return (
    catalog.value.uniques[r[1]]?.[0] ||
    marketUniqueNames.get(r[1]) ||
    uniquePages.get(r[1])?.recipe ||
    (r[0]?.startsWith('matpack_') && coinName(r[0].slice(8))) ||
    catalog.value.bases[r[0]] ||
    basesById.get(r[0])?.name ||
    (r[1] || r[0]).replaceAll('_', ' ')
  );
}
const low = ref(true);

const sections = {
  'Уникальное оружие': ['MainHand'],
  'Уникальная броня': ['Helm', 'Chest', 'Boots', 'Gloves'],
  'Уникальные украшения': ['Ring', 'Amulet', 'Belt'],
  'Вторая рука': ['OffHand'],
};
const dropSections = {
  'Дроп боссов': (d) => d.bossDrop,
  Ядро: (d) => d.sources.some((s) => /^(The Core|Core Guardian|Core Lord)\b/.test(s)),
  'Древние катакомбы': (d) => d.sources.includes('The Ancient Catacombs'),
  'Миры гномов': (d) => d.sources.some((s) => s.startsWith('The Gnome Realms')),
  'Пустыня тундры': (d) => d.sources.some((s) => s.startsWith('The Tundra Desert')),
  Oathborn: (d) => d.sources.some((s) => s.startsWith('Oathborn')),
  'Общий пул выпадения': (d) => d.pool === 'World',
};
function categoryMatch(r) {
  const match = dropSections[category.value];
  if (match) return Boolean(uniqueDrops[r[1]] && match(uniqueDrops[r[1]]));
  return (
    category.value === categories[0] ||
    group(r) === category.value ||
    Boolean(r[1] && sections[category.value]?.includes(r[3])) ||
    ((category.value === 'Руны' || category.value === 'Идолы') &&
      (category.value === 'Руны' ? runeBases.has(r[0]) : r[0].includes('idol')))
  );
}
const coins = computed(() => currencyList(current.value.map((r) => r[4])));
const basesById = new Map([...runeItems, ...cubeItems.bases].map((base) => [base.id, base]));
const marketCandidates = computed(() => {
  if (focus.value) return current.value.filter(categoryMatch);
  const quote = currency.value === 'rivenstone' ? 'gloomsilver' : currency.value;
  const quoted = current.value.filter((row) => row[4] === quote);
  const listed = new Set(quoted.map((row) => row[1]));
  const listedBases = new Set(quoted.filter((row) => !row[1]).map((row) => row[0]));
  const missingUniques = cubeItems.uniques
    .filter(({ id }) => !listed.has(id))
    .map(({ id, base }) => [base, id, 'Unique', basesById.get(base)?.slot, quote, null, null, 0]);
  const missingBases = [...basesById.values()]
    .filter(({ id }) => !listedBases.has(id))
    .map(({ id, slot }) => [id, '', '', slot, quote, null, null, 0]);
  return [...quoted, ...missingUniques, ...missingBases].filter(categoryMatch);
});
const slots = computed(() =>
  [...new Set(marketCandidates.value.map((r) => r[3]).filter(Boolean))].sort(),
);
const quoteTime = computed(() => Date.parse(quoteSnapshot.value?.time));
const noQuoteText = computed(() => quoteAbsenceLabel(quoteTime.value, quoteSnapshot.value?.capped));
const periodEnd = computed(() => (archived.value ? Date.parse(last.value) : refreshTime.value));
function change(r) {
  if (dailyCharts.value)
    return Number.isFinite(r[5]) ? dailyMedianChange(chartHistory.value.get(key(r))) : null;
  return medianChange(
    history.value.get(key(r)),
    r[5],
    quoteTime.value,
    periodEnd.value,
    days.value,
  );
}
const focus = ref(null);
const modQuery = ref('');
const modWords = computed(() => [
  ...new Set(modQuery.value.trim().toLowerCase().split(/\s+/).filter(Boolean)),
]);
function catalogMods(row) {
  return catalog.value.uniqueMods?.[row[1]] || [];
}
function sampleFor(row) {
  return catalog.value.samples?.[[row[0], row[1], row[2], row[4]].join('|')];
}
function matchesLine(line) {
  const text = line.toLowerCase();
  return modWords.value.every((w) => text.includes(w));
}
function matchesMods(row) {
  if (!modWords.value.length) return true;
  return [catalogMods(row), catalog.value.implicits?.[row[0]], sampleFor(row)?.mods].some((lines) =>
    lines?.some(matchesLine),
  );
}
function fragments(line) {
  const parts = [];
  let start = 0;
  const text = line.toLowerCase();
  while (start < line.length) {
    let next = -1,
      word = '';
    for (const w of modWords.value) {
      const pos = text.indexOf(w, start);
      if (pos >= 0 && (next < 0 || pos < next || (pos === next && w.length > word.length))) {
        next = pos;
        word = w;
      }
    }
    if (next < 0) {
      parts.push([line.slice(start), false]);
      break;
    }
    if (next > start) parts.push([line.slice(start, next), false]);
    parts.push([line.slice(next, next + word.length), true]);
    start = next + word.length;
  }
  return parts;
}
const tipSource = computed(
  () =>
    hover.value?.lot?.mods ||
    (sample.value?.mods?.length ? sample.value.mods : catalogMods(hover.value.row)).map(
      (text, i) => ({
        text,
        kind: sample.value?.mods?.length ? sample.value.kinds?.[i] : 'Unique',
      }),
    ),
);
const modifierPreview = computed(() => {
  const row = hover.value?.row;
  return row
    ? marketModifierPreview(tipSource.value, marketUniqueReference.get(row[1]), row[0], row[1])
    : marketModifierPreview([]);
});
const tipLines = computed(() => modifierPreview.value.valid);
const catalogMatches = computed(() =>
  hover.value &&
  !hover.value.lot &&
  modWords.value.length &&
  !tipLines.value.some((m) => matchesLine(m.text))
    ? catalogMods(hover.value.row).filter(matchesLine)
    : [],
);
const rows = computed(() =>
  marketCandidates.value
    .filter(
      (r) =>
        (!focus.value ||
          (r[0] === focus.value.base &&
            r[1] === focus.value.uid &&
            (!focus.value.rarity || r[2] === focus.value.rarity))) &&
        r[4] === (currency.value === 'rivenstone' ? 'gloomsilver' : currency.value) &&
        (!slot.value || r[3] === slot.value) &&
        r[7] >= min.value &&
        (low.value || focus.value || r[7] >= 3 || exactNoOfferMatch(r, query.value, name(r))) &&
        matchesDrop(r) &&
        matchesMods(r) &&
        (exactNoOfferMatch(r, query.value, name(r)) ||
          (name(r) + ' ' + r[0] + ' ' + r[1])
            .toLowerCase()
            .includes(query.value.trim().toLowerCase())),
    )
    .sort((a, b) => {
      if (sort.value === 0) {
        const byName = name(a).localeCompare(name(b), locale.value, { numeric: true });
        return descending.value ? -byName : byName;
      }
      const value = (r) => (sort.value === 8 ? change(r) : r[sort.value]);
      const x = value(a),
        y = value(b);
      return (
        (x == null) - (y == null) ||
        (descending.value ? y - x : x - y) ||
        name(a).localeCompare(name(b))
      );
    }),
);
function order(i) {
  descending.value = sort.value === i ? !descending.value : i !== 0;
  sort.value = i;
}
watch(
  [low, category, currency, query, dropQuery, modQuery, slot, min, sort, descending, days],
  () => (page.value = 0),
);
watch(
  () => rows.value.length,
  (length) => {
    page.value = Math.min(page.value, Math.max(0, Math.ceil(length / 50) - 1));
  },
);
const shown = computed(() => rows.value.slice(page.value * 50, page.value * 50 + 50));
const fmt = (n) => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 2 }).format(n);
let refreshTimer;
onUnmounted(() => {
  clearInterval(refreshTimer);
  clearTimeout(closeTimer);
  clearTimeout(openPreviewTimer);
});
async function load(background = false) {
  refreshTime.value = Date.now();
  if (!background) loading.value = true;
  error.value = false;
  try {
    data.value = await loadHistory();
    refreshTime.value = Date.now();
  } catch {
    error.value = true;
  } finally {
    loading.value = false;
  }
}
onMounted(() => {
  window.oath.listen((d) => {
    if (d.kind === 'update') updateState.value = d;
    if (d.kind === 'section') {
      fromFavorites.value = Boolean(d.fromFavorites);
      if (d.section === 'guides' && d.item?.wiki) {
        const source = dropSourcePages.get(d.item.wiki.source);
        guideEntry.value = {
          bookmark: source
            ? { mode: 'database', category: source.category, group: source.group, id: source.id }
            : d.item.wiki,
        };
        tab.value = 'guides';
      } else if (d.section === 'market' && d.item?.category) {
        back();
        focus.value = null;
        category.value = d.item.category;
        tab.value = 'market';
      } else if (d.section === 'market' && d.item) openWikiUnique(d.item, null);
      else if (d.section === 'ladder' && d.item?.hero) linkedBuilds({ hero: d.item.hero });
      else if (d.section === 'home') {
        hover.value = null;
        tab.value = 'home';
      } else if (['ladder', 'guides', 'hud'].includes(d.section)) navigate(d.section);
      else {
        tab.value = 'market';
        back();
      }
    }
    if (d.kind === 'appraisal') appraisal.value = d;
    if (d.kind === 'catalog') {
      refreshTime.value = Date.now();
      const leagueId = marketLeague?.id;
      const liveRows = selectMarketSnapshot(d, undefined, leagueId, refreshTime.value)?.rows;
      if (
        !selectMarketSnapshot(catalog.value, undefined, leagueId, refreshTime.value) &&
        liveRows?.length &&
        !liveRows.some((r) => r[4] === currency.value)
      )
        currency.value = liveRows[0][4];
      catalog.value = d;
      requestLots();
    }
    if (
      d.kind === 'market-lots' &&
      detail.value &&
      d.identity?.length === 3 &&
      d.identity.every((v, i) => v === detail.value[i])
    ) {
      if (hover.value?.lot && lots.value?.date !== d.date) hover.value = null;
      lots.value = d;
      lotPage.value = Math.min(lotPage.value, Math.max(0, Math.ceil(d.listings.length / 50) - 1));
    }
    if (d.kind === 'trend') {
      tab.value = 'market';
      back();
      dropQuery.value = '';
      focus.value = d;
      query.value = '';
      modQuery.value = '';
      category.value = categories[0];
      currency.value = d.coin;
      sort.value = d.metric === 'ask' ? 6 : 5;
      days.value = d.days;
      min.value = 1;
      slot.value = '';
      page.value = 0;
      if (d.rarity) {
        const row = current.value.find(
          (r) => r[0] === d.base && r[1] === d.uid && r[2] === d.rarity && r[4] === d.coin,
        );
        openLots(row || [d.base, d.uid, d.rarity, '', d.coin]);
      }
    }
  });
  load();
  refreshTimer = setInterval(() => load(true), 300000);
});
</script>
<template>
  <main class="economy">
    <div class="hub-heading">
      <header class="window-bar">
        <button
          class="nav-back"
          :disabled="tab === 'home' && !fromFavorites"
          :title="t('Назад')"
          :aria-label="t('Назад')"
          @click="previousPage"
        >
          ←
        </button>
        <span class="brand"><img src="/tray.png" alt="" />oath.tools <LeaguePicker /></span>
        <SectionNav :active="activeSection" @navigate="navigate" />
        <button
          class="hub-favorites"
          :aria-label="t('Избранное')"
          :title="t('Избранное')"
          @click="fromDashboard('favorites')"
        >
          ★
        </button>
        <Bookmark v-if="tab === 'guides' && guidePanel?.bookmark" v-bind="guidePanel.bookmark" />
        <Bookmark
          v-else-if="tab === 'ladder' && ladderPanel?.bookmark"
          v-bind="ladderPanel.bookmark"
        />
        <Bookmark
          v-else-if="tab === 'market' && detail?.[1]"
          :route="{ section: 'market', base: detail[0], uid: detail[1], rarity: detail[2] }"
          :title="name(detail)"
          :icon="itemIcon(detail[0], detail[1]) || './tray.png'"
        />
        <Bookmark
          v-else
          :route="tab === 'market' ? { section: tab, category } : { section: tab }"
          :title="
            t(
              { home: 'Главная', market: category, ladder: 'Ладдер', guides: 'Вики', hud: 'HUD' }[
                tab
              ] || tab,
            )
          "
          icon="./tray.png"
        />
        <Settings :update-state="updateState" />
        <WindowActions />
        <button
          class="close-window"
          :aria-label="t('Закрыть')"
          :title="t('Закрыть')"
          @click="closeMarket"
        >
          <WindowGlyph close />
        </button>
      </header>
      <UpdateBanner />
    </div>
    <Dashboard v-if="tab === 'home'" :catalog="catalog" @open="openHomeShortcut" />
    <section v-if="tab === 'hud'" style="grid-column: 1/-1; min-width: 0">
      <PersonalStats setup-hud :target-visit="targetVisit" @visit-revealed="targetVisit = null" />
    </section>
    <CraftGuides
      v-if="tab === 'guides'"
      ref="guidePanel"
      :unique-index="uniqueIndex"
      :market-rows="current"
      :price-source="referenceMarket"
      :exchange="catalog.exchange"
      :initial-guide="guideEntry"
      @builds="linkedBuilds"
      @open-unique="openWikiUnique"
    /><Ladder
      v-if="tab === 'ladder' || profileArticle"
      v-show="tab === 'ladder'"
      ref="ladderPanel"
      :catalog="catalog"
      :worn="worn"
      :link="ladderLink"
      :appraisal="appraisal"
      :history-data="data"
      :gear-market="ladderMarket"
      :market-league-id="marketLeague?.id"
      @wiki="openProfileArticle"
      @market="openWikiUnique($event, null)"
      @shared-opened="ladderLink = null"
      @clear="worn = ''"
    />

    <aside v-if="tab === 'market'">
      <button
        :class="{ active: category === 'personal' }"
        @click="
          back();
          focus = null;
          category = 'personal';
        "
      >
        {{ locale === 'ru' ? 'Личная статистика' : 'Personal stats' }}
      </button>
      <h2>{{ t('Категории') }}</h2>
      <button
        v-for="c in categories"
        :key="c"
        :class="{ active: c === category }"
        @click="
          back();
          focus = null;
          category = c;
        "
      >
        <img :title="t(c)" class="category-icon" :src="'./' + categoryIcons[c]" alt="" />{{ t(c) }}
      </button>
      <h2>{{ t('Экипировка') }}</h2>
      <button
        v-for="(_, c) in sections"
        :key="c"
        :class="{ active: c === category }"
        @click="
          back();
          focus = null;
          category = c;
        "
      >
        <img :title="t(c)" class="category-icon" :src="'./' + categoryIcons[c]" alt="" />{{ t(c) }}
      </button>
      <h2>{{ t('Источники и механики') }}</h2>
      <button
        v-for="(_, c) in dropSections"
        :key="c"
        :class="{ active: category === c }"
        @click="
          back();
          focus = null;
          dropQuery = '';
          category = c;
        "
      >
        <img class="category-icon" :src="'./' + categoryIcons[c]" alt="" />{{ t(c) }}
      </button>
    </aside>
    <section
      v-if="tab === 'market'"
      ref="marketSection"
      class="market-content"
      @scroll="hover = null"
    >
      <PersonalStats v-if="category === 'personal'" /><template
        v-else-if="category === 'Валюты' && !detail"
        ><h1>{{ t('Валюты') }}</h1>
        <p>
          {{ t('Цена за единицу в Gloomsilver') }} ·
          <template v-if="referenceMarket">{{ t('Справочные цены публичной лиги') }} · </template>
          <span v-if="marketName">{{ marketName }} · </span>
          <span v-if="currencySnapshot">{{ localTime(currencySnapshot.time, locale) }}</span>
          <span v-else>{{ t('Снимок рынка ещё не получен') }}</span>
        </p>
        <p v-if="currencyBook?.rivenstone?.rate">
          1 Rivenstone ≈ {{ fmt(currencyBook.rivenstone.rate) }} Gloomsilver
        </p>
        <p v-else-if="currencySnapshot && currencyBook && !anyQuotes" role="status">
          {{ t('В этом снимке рынка нет котировок обмена.') }}
          {{ t('Счётчик показывает объявления с ценой в этой валюте, а не обменные предложения.') }}
        </p>
        <label v-if="anyQuotes"
          ><input v-model="showUnquoted" type="checkbox" />
          {{ t('Показать валюты без котировок') }} ({{
            exchangeCoins.filter((c) => !hasQuote(c)).length
          }})</label
        >
        <table class="exchange">
          <thead>
            <tr>
              <th>{{ t('Валюта') }}</th>
              <th>{{ t('Купить за') }}</th>
              <th>{{ t('Продать за') }}</th>
              <th>{{ t('По рынку') }}</th>
              <th>{{ t('Золото за единицу') }}</th>
              <th>{{ t('Динамика') }} · 24 h</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="c in exchangeCoins.filter((c) => !anyQuotes || showUnquoted || hasQuote(c))"
              :key="c"
            >
              <td>
                <CurrencyHelp :coin="c" @read="openCurrencyRecipe" /><small
                  >{{ t('Лотов с ценой в валюте') }} ·
                  {{ currencyBook ? (currencyBook[c]?.usage ?? 0) : '–' }}</small
                >
              </td>
              <td v-for="side in ['buy', 'sell']" :key="side">
                <template v-if="currencyBook?.[c]?.[side] != null"
                  >{{ fmt(currencyBook[c][side]) }}
                  <img
                    :title="coinName('gloomsilver')"
                    :src="coinIcon('gloomsilver')"
                    alt="Gloomsilver"
                  /><small
                    >{{ t('Лотов') }} {{ currencyBook[c][side + 'N'] }} · {{ t('Продавцов') }}
                    {{ currencyBook[c][side + 'Sellers'] }}</small
                  ></template
                ><span v-else>—</span>
              </td>
              <td>
                <template v-if="currencyBook?.[c]?.rate"
                  >≈ {{ fmt(currencyBook[c].rate) }}
                  <img
                    :title="coinName('gloomsilver')"
                    :src="coinIcon('gloomsilver')"
                    alt="Gloomsilver"
                  /><small>{{
                    t(
                      {
                        basket: 'По товарам',
                        spread: 'Двусторонний обмен',
                        buy: 'Купить за',
                        sell: 'Продать за',
                      }[currencyBook[c].source],
                    )
                  }}</small></template
                ><span v-else>—</span>
              </td>
              <td>
                <template v-if="currencyBook?.[c]?.goldAsk != null"
                  >{{ fmt(currencyBook[c].goldAsk) }}
                  <img :src="coinIcon('gold')" alt="Gold" /></template
                ><span v-else>—</span>
              </td>
              <td>
                <MarketSparkline
                  v-if="currencyHistory[c]?.length > 1"
                  :points="currencyHistory[c]"
                  currency="Gloomsilver"
                  :locale="locale"
                />
                <span
                  v-else-if="currencyHistory[c]?.length === 1"
                  :title="localTime(Math.round(currencyHistory[c][0][0] * 86400000), locale)"
                >
                  {{
                    currencyHistory[c][0][1].toLocaleString(locale, { maximumFractionDigits: 4 })
                  }}
                  <img :src="coinIcon('gloomsilver')" alt="Gloomsilver" />
                  <small>{{ t('Одна котировка') }}</small>
                </span>
                <span v-else>—</span>
              </td>
            </tr>
          </tbody>
        </table></template
      ><template v-else-if="detail"
        ><button ref="returnButton" class="return" @click="returnToList">
          {{ t('Рынок') }} › {{ t(category) }}
        </button>
        <MarketItemCard
          v-model:days="days"
          :reference-market="referenceMarket"
          :row="detail"
          :name="name(detail)"
          :base="catalog.bases[detail[0]] || basesById.get(detail[0])?.name"
          :quote="detailQuote"
          :history-loading="loading"
          :history-error="error"
          :points="detailPoints"
          @retry-history="load()"
        >
          <template #actions>
            <button
              v-if="uniquePages.has(detail[1])"
              class="market-item-action"
              :title="name(detail)"
              @click="openCurrencyRecipe(uniquePages.get(detail[1]))"
            >
              {{ t('Предмет в Вики') }} ↗
            </button>
            <button
              v-if="baseArticles.has(detail[0])"
              class="market-item-action"
              :title="baseArticles.get(detail[0]).title"
              @click="openCurrencyRecipe(baseArticles.get(detail[0]))"
            >
              {{ t('База в Вики') }} ↗
            </button>
            <button
              v-if="detail[1] && !selectedLeague.private"
              class="market-item-action"
              @click="goLadder(detail[1])"
            >
              {{ t('Кто носит') }} →
            </button>
          </template>
          <MarketDropInfo :drop-info="uniqueDrops[detail[1]]" @read="openCurrencyRecipe" />
          <template #facts><UniqueFacts :uid="detail[1]" /></template>
          <template v-if="detail[1]" #usage
            ><LeagueUsage :unique="detail[1]" @builds="linkedBuilds"
          /></template>
        </MarketItemCard>
        <div class="market-listings-heading">
          <div class="market-heading-main">
            <h2>
              {{ t('Предложения') }}
              <span v-if="lots?.ready" class="market-meta-pill">{{ ordered.length }}</span>
            </h2>
            <p class="market-league">
              <strong>{{ t('Все валюты') }}</strong>
              <span v-if="referenceMarket">{{ referenceMarket }}</span>
            </p>
          </div>
          <div v-if="lots?.date || lots?.capped" class="market-quote">
            <span v-if="lots?.date" class="market-quote-label">
              {{
                t(
                  lots.snapshotOrigin === 'cached'
                    ? 'Сохранённый снимок'
                    : 'Последний снимок рынка',
                )
              }}
            </span>
            <time v-if="lots?.date" :datetime="lots.date" :title="lots.date">
              {{ localTime(lots.date, locale) }}
            </time>
            <span v-if="lots?.capped" class="market-meta-pill market-meta-warning">
              {{ t('Лимит API') }}
            </span>
          </div>
        </div>
        <PageLoading v-if="!lots || (!lots.ready && lots.date)" />
        <p v-else-if="!lots.ready">{{ t('Снимок рынка ещё не получен') }}</p>
        <p v-else-if="!ordered.length">
          {{ t(lots.capped ? 'Нет предложений в выборке' : 'Нет предложений в снимке') }}
        </p>
        <table v-else-if="ordered.length" class="lotlist">
          <thead>
            <tr>
              <th>{{ t('Предмет') }}</th>
              <th>{{ t('Продавец') }}</th>
              <th>ilvl</th>
              <th>×</th>
              <th>{{ t('Цена за шт.') }}</th>
              <th class="listing-age">{{ t('Выставлен') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="lot in ordered.slice(lotPage * 50, (lotPage + 1) * 50)"
              :key="lot.id"
              tabindex="0"
              @mouseenter="preview(detail, $event, lot)"
              @mouseleave="leave"
              @focus="preview(detail, $event, lot)"
              @blur="leave"
              @keydown.esc="hover = null"
            >
              <td>{{ lot.title || name(detail) }}</td>
              <td>{{ lot.seller }}</td>
              <td>{{ lot.level }}</td>
              <td>{{ lot.count }}</td>
              <td>
                <span class="money"
                  ><span v-if="!unitPriceEntries(lot.prices, lot.count).length">—</span
                  ><template v-for="([c, n], j) in unitPriceEntries(lot.prices, lot.count)" :key="c"
                    ><span v-if="j">+</span>{{ fmt(n) }}
                    <img
                      v-if="coinIcon(c)"
                      :src="coinIcon(c)"
                      :alt="coinName(c)"
                      :title="coinName(c)"
                    /><span v-else>{{ coinName(c) }}</span></template
                  ><PriceEquivalent
                    v-if="lot.count > 0"
                    :book="catalog.exchange || {}"
                    :prices="lot.prices"
                    :count="lot.count"
                /></span>
              </td>
              <td class="listing-age">
                <time
                  v-if="listingAge(lot.listedAt) !== '—'"
                  :datetime="lot.listedAt"
                  :title="localTime(lot.listedAt, locale)"
                  >{{ listingAge(lot.listedAt) }}</time><span v-else>—</span>
              </td>
            </tr>
          </tbody>
        </table>
        <nav v-if="ordered.length > 50">
          <button :disabled="lotPage === 0" @click="lotPage--">{{ t('Предыдущая') }}</button>{{
            lotPage + 1
          }}
          / {{ Math.ceil(ordered.length / 50)
          }}<button :disabled="(lotPage + 1) * 50 >= ordered.length" @click="lotPage++">
            {{ t('Следующая') }}
          </button>
        </nav>
        <RecentMarketOffers :offers="lots?.previous" /> </template
      ><template v-else
        ><div class="crumb">
          <button
            @click="
              focus = null;
              category = categories[0];
              query = '';
              slot = '';
            "
          >
            {{ t('Рынок') }}
          </button>
          › {{ t(category) }} <span v-if="focus"> › {{ name([focus.base, focus.uid]) }}</span>
        </div>
        <div class="market-overview">
          <div class="market-heading-main">
            <h1>
              {{ focus ? name([focus.base, focus.uid]) : t(category) }}
              <button v-if="focus" :title="t('Все предметы')" @click="focus = null">×</button>
            </h1>
            <p v-if="marketName" class="market-league">
              <strong>{{ marketName }}</strong>
              <span v-if="referenceMarket">{{ t('Справочные цены публичной лиги') }}</span>
            </p>
          </div>
          <div v-if="quoteSnapshot" class="market-quote">
            <span class="market-quote-label">{{ t('Цены выставления') }}</span>
            <time :datetime="quoteSnapshot.time" :title="quoteSnapshot.time">
              {{ localTime(quoteSnapshot.time, locale) }}
            </time>
            <span class="market-meta-pill">
              {{
                t(
                  quoteSnapshot.source === 'archive'
                    ? 'Архивный снимок'
                    : quoteSnapshot.source === 'scanner-cache'
                      ? 'Сохранённый снимок'
                      : 'Последний снимок рынка',
                )
              }}
            </span>
            <span v-if="quoteSnapshot.capped" class="market-meta-pill market-meta-warning">
              {{ t('Лимит API') }}
            </span>
            <span v-else-if="quoteSnapshot.capped === null" class="market-meta-pill">
              {{ t('Полнота списка предложений неизвестна') }}
            </span>
          </div>
          <p v-else-if="!loading" class="market-empty-quote" role="status">
            {{ t('Снимок рынка ещё не получен') }}
          </p>
        </div>
        <div class="market-analysis">
          <span>
            {{ t('Снимков за период') }}: <strong>{{ period.length }}</strong>
          </span>
          <span
            v-if="!archived && marketLeague && !loading"
            :class="{ 'market-meta-warning': archiveState !== 'available' }"
            :role="archiveState !== 'available' ? 'status' : undefined"
          >
            {{
              t(
                archiveState === 'unavailable'
                  ? 'Архив рынка недоступен'
                  : archiveState === 'delayed'
                    ? 'Архив рынка отстаёт'
                    : 'Последний снимок архива',
              )
            }}<template v-if="archiveState !== 'unavailable' && last"
              >: <time :datetime="last" :title="last">{{ localTime(last, locale) }}</time></template
            >
          </span>
          <span v-if="archived && last">
            {{ t('Последний снимок архива') }}:
            <time :datetime="last" :title="last">{{ localTime(last, locale) }}</time>
          </span>
        </div>
        <button
          v-if="wikiSections[category]"
          class="wiki-link"
          @click="openCurrencyRecipe(wiki.find((g) => g.id === wikiSections[category]))"
        >
          {{ t('Вики') }} · {{ t(category) }} ↗
        </button>
        <div class="econfilters">
          <label
            >{{ t('Предмет')
            }}<input v-model="query" :placeholder="t('Поиск по названию')" /></label
          ><label
            >{{ t('Модификаторы')
            }}<input
              v-model="modQuery"
              type="search"
              class="mod-text-search"
              :placeholder="t('Текст мода')"
          /></label>
          <label
            >{{ t('Источник выпадения')
            }}<input v-model="dropQuery" type="search" :placeholder="t('Босс или зона')"
          /></label>
          <div class="coinfilter">
            {{ t('Валюта')
            }}<SearchChoice
              v-model="currency"
              :options="coins.map((id) => ({ value: id, label: coinName(id), icon: coinIcon(id) }))"
            />
          </div>
          <label
            >{{ t('Слот')
            }}<SearchChoice
              v-model="slot"
              :options="[
                { value: '', label: t('Все слоты') },
                ...slots.map((s) => ({ value: s, label: s })),
              ]" /></label
          ><label>{{ t('Мин. лотов') }}<input v-model.number="min" type="number" min="0" /></label
          ><label
            >{{ t('Период')
            }}<SearchChoice
              v-model="days"
              :options="[
                { value: 1, label: '24 h' },
                ...[7, 30].map((n) => ({ value: n, label: n + ' ' + t('дн.') })),
              ]" /></label
          ><label class="low"
            ><input v-model="low" type="checkbox" />{{ t('Показать редкие предложения') }}</label
          >
        </div>
        <button @click="resetFilters">{{ t('Сбросить фильтры') }}</button>
        <p v-if="low && shown.some((r) => r[7] > 0 && r[7] < 3)" class="warn">
          {{ t('При 1–2 лотах медиана ненадёжна') }}
        </p>
        <PageLoading v-if="loading" />
        <p v-else-if="error">
          {{ t('Не удалось загрузить историю') }}
          <button @click="load()">{{ t('Повторить') }}</button>
        </p>
        <table v-if="!loading && (!error || rows.length)">
          <thead>
            <tr>
              <th
                v-for="[i, k] in [
                  [0, 'Предмет'],
                  [5, 'Медиана'],
                  [6, 'Мин.'],
                  [8, 'За период'],
                  [7, 'Лотов'],
                ]"
                :key="i"
                :class="{ sorted: sort === i }"
                scope="col"
                :aria-sort="sort === i ? (descending ? 'descending' : 'ascending') : undefined"
              >
                <button type="button" @click="order(i)">
                  {{ t(k) }}
                  <span aria-hidden="true">{{ sort === i ? (descending ? '↓' : '↑') : '↕' }}</span>
                </button>
              </th>
              <th>{{ t('Динамика') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="r in shown"
              :key="key(r)"
              :data-market-key="key(r)"
              class="open-lots"
              @click="openListItem(r)"
            >
              <td>
                <div
                  class="identity"
                  role="button"
                  tabindex="0"
                  @keydown.enter.prevent="openListItem(r)"
                  @keydown.space.prevent="openListItem(r)"
                  @mouseenter="hoverIdentity(r, $event)"
                  @focus="preview(r, $event)"
                  @mouseleave="leave"
                  @blur="leave"
                  @keydown.esc="hover = null"
                >
                  <span class="artbox"
                    ><ItemArtwork :src="itemIcon(r[0], r[1])" loading="lazy"
                  /></span>
                  <div>
                    {{ name(r)
                    }}<small>{{ t(r[2]) }} {{ r[1]?.endsWith('_primal') ? '· Primal' : '' }}</small>
                  </div>
                </div>
              </td>
              <td v-for="i in [5, 6]" :key="i" :class="{ sorted: sort === i }">
                <span v-if="r[i] == null">—</span>
                <div
                  v-else-if="r[4] === 'gloomsilver' && catalog.exchange?.rivenstone?.rate"
                  class="money"
                >
                  <template
                    v-for="(unit, n) in currency === 'rivenstone'
                      ? ['rivenstone', 'gloomsilver']
                      : ['gloomsilver', 'rivenstone']"
                    :key="unit"
                    ><span v-if="n" class="slash">/</span
                    ><span>{{
                      fmt(unit === 'rivenstone' ? r[i] / catalog.exchange.rivenstone.rate : r[i])
                    }}</span
                    ><img :title="coinName(unit)" :src="coinIcon(unit)" :alt="coinName(unit)"
                  /></template>
                </div>
                <div v-else class="money">
                  {{ fmt(r[i]) }}
                  <img
                    v-if="coinIcon(r[4])"
                    :title="coinName(r[4])"
                    :src="coinIcon(r[4])"
                    :alt="coinName(r[4])"
                  /><small v-else>{{ coinName(r[4]) }}</small>
                </div>
                <small
                  v-if="i === 6 && r[6] != null && r[8] != null"
                  class="near"
                  :title="t('От минимума до +10% включительно')"
                  >{{ t('Лотов до +10%') }} · {{ r[8] }}</small
                >
              </td>
              <td
                :title="change(r) == null ? t('Нужны две медианы за выбранный период') : undefined"
                :class="change(r) > 0 ? 'up' : change(r) < 0 ? 'down' : ''"
              >
                {{ change(r) == null ? '—' : (change(r) > 0 ? '+' : '') + fmt(change(r)) + '%' }}
              </td>
              <td>
                <small v-if="exactNoOfferMatch(r, query, name(r))">
                  {{ coinName(r[4]) }} · {{ t(noQuoteText) }}
                </small>
                <template v-else>{{ r[7] }}</template>
              </td>
              <td>
                <MarketSparkline
                  :points="chartPoints(chartHistory.get(key(r)))"
                  :daily="dailyCharts"
                  :currency="coinName(r[4])"
                  :locale="locale"
                />
              </td>
            </tr>
          </tbody>
        </table>
        <p v-if="!loading && !error && !rows.length">{{ t('Нет совпадений') }}</p>
        <nav v-if="rows.length > 50">
          <button :disabled="page === 0" @click="page--">{{ t('Предыдущая') }}</button>
          {{ page + 1 }} / {{ Math.ceil(rows.length / 50) }}
          <button :disabled="(page + 1) * 50 >= rows.length" @click="page++">
            {{ t('Следующая') }}
          </button>
        </nav></template
      >
    </section>
    <div
      v-if="hover"
      ref="tipElement"
      role="tooltip"
      tabindex="0"
      class="itemtip oath-item-tip"
      :data-rarity="hover.row[2]?.toLowerCase()"
      @mouseenter="hold"
      @mouseleave="leave"
      @focus="hold"
      @blur="leave"
      @wheel.stop
      @keydown.esc="hover = null"
    >
      <ItemArtwork :src="itemIcon(hover.row[0], hover.row[1])" class="tip-icon" />
      <h3>{{ hover.lot?.title || name(hover.row) }}</h3>
      <small
        >{{ t(hover.row[2]) }} · {{ catalog.bases[hover.row[0]] || hover.row[0] }}
        <template v-if="hover.lot || sample"
          >· ilvl {{ hover.lot?.level ?? sample.level }}</template
        ></small
      >
      <MarketDropInfo :drop-info="dropInfo" @read="openCurrencyRecipe" />
      <div v-if="catalog.implicits?.[hover.row[0]]?.length" class="tipbase">
        <p v-for="(line, index) in catalog.implicits[hover.row[0]]" :key="index">
          <template v-for="([part, hit], offset) in fragments(line)" :key="offset"
            ><mark v-if="hit">{{ part }}</mark
            ><template v-else>{{ part }}</template></template
          >
        </p>
      </div>
      <ul class="readable-mods">
        <li v-for="(mod, i) in tipLines" :key="i">
          <span
            ><template v-for="([part, hit], offset) in fragments(mod.text)" :key="offset"
              ><mark v-if="hit">{{ part }}</mark
              ><template v-else>{{ part }}</template></template
            ></span
          ><AffixBadge :kind="mod.kind" /><b v-if="mod.rank">{{ mod.rank }}</b>
        </li>
      </ul>
      <MarketModifierStatus :preview="modifierPreview" />
      <div v-if="catalogMatches.length && !modifierPreview.ranges.length">
        <small>{{ t('Модификаторы из каталога') }}</small>
        <p v-for="(line, index) in catalogMatches" :key="index">
          <template v-for="([part, hit], offset) in fragments(line)" :key="offset"
            ><mark v-if="hit">{{ part }}</mark
            ><template v-else>{{ part }}</template></template
          >
        </p>
      </div>
      <footer v-if="hover.lot">
        {{ hover.lot.seller || '—' }} ·
        {{
          unitPriceEntries(hover.lot.prices, hover.lot.count)
            .map(([c, v]) => fmt(v) + ' ' + coinName(c))
            .join(' + ') || '—'
        }}
      </footer>
      <footer v-else-if="sample">
        {{ t('Пример лота') }} · {{ fmt(sample.price) }} {{ coinName(hover.row[4]) }}
      </footer>
      <div v-if="baseArticles.has(hover.row[0])" class="tip-actions">
        <button
          class="wearers wiki-link"
          @click="openCurrencyRecipe(baseArticles.get(hover.row[0]))"
        >
          {{ baseArticles.get(hover.row[0]).title }} · Wiki ↗
        </button>
      </div>
    </div>
  </main>
</template>
<style scoped>
.tip-actions {
  display: flex;
  justify-content: flex-end;
  clear: both;
  margin-top: 8px;
}
.tip-actions .wiki-link {
  margin: 0;
}
.hub-heading {
  grid-column: 1/-1;
}
.hub-heading .window-bar {
  min-height: 40px;
}
.market-content {
  container: market-content / inline-size;
}
.economy {
  height: 100vh;
  display: grid;
  grid-template: auto minmax(0, 1fr) / 145px minmax(0, 1fr);
  background: #141923;
  border: 1px solid #434e60;
  border-radius: 10px;
  overflow: hidden;
}
header {
  grid-column: 1/3;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 14px;
  background: #202733;
  -webkit-app-region: drag;
}
header img {
  width: 21px;
}
header b {
  flex: 1;
  color: #a8b6c6;
  font-size: 12px;
}
header button {
  font-size: 21px;
}
aside {
  padding: 18px 8px;
  border-right: 1px solid #333d4a;
}
aside h2 {
  padding-left: 8px;
  color: #99a9ba;
}
aside button {
  display: block;
  border-radius: 6px;
  width: 100%;
  text-align: left;
  padding: 8px;
}
.active {
  background: #2c3c41;
  color: #b3e3cb;
}
section {
  padding: 18px 22px;
  overflow: auto;
}
h1 {
  color: #f2e2c1;
}
p {
  color: #abb6c7;
  margin: 4px 0 12px;
}
.econfilters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 14px 0;
}
.econfilters label {
  display: grid;
  gap: 3px;
  color: #b5c2d1;
  font-size: 12px;
}
.econfilters input,
.econfilters select {
  border: 1px solid #414c5b;
  background: #202733;
  padding: 5px;
  border-radius: 5px;
}
.econfilters input[type='number'] {
  width: 65px;
}
td,
th {
  text-align: right;
}
td:first-child,
th:first-child {
  text-align: left;
}
td img {
  width: 28px;
  height: 28px;
  object-fit: contain;
  display: inline-block;
  margin-right: 7px;
  vertical-align: middle;
}
td small {
  margin-left: 5px;
}
td svg {
  width: 78px;
  height: 24px;
  margin-left: auto;
}
nav {
  display: flex;
  gap: 15px;
  align-items: center;
  justify-content: center;
  margin: 12px;
}
button:disabled {
  opacity: 0.4;
}

.economy {
  background: #1d272f;
  grid-template-columns: 180px minmax(0, 1fr);
}
aside {
  background: #141d24;
}
aside h2 {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  margin: 18px 0 8px;
}
.active {
  border-left: 3px solid #12bc9b;
}
.crumb {
  color: #9eb2c2;
  margin: 0 0 12px;
}
.crumb button {
  color: #9fc9db;
}
h1 {
  font-size: 27px;
  color: #f4f6f8;
}
.market-overview,
.market-listings-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  column-gap: 22px;
  row-gap: 12px;
  border-bottom: 1px solid #354753;
  padding-bottom: 13px;
}
.market-listings-heading {
  margin-top: 20px;
  margin-bottom: 10px;
}
.market-heading-main {
  min-width: 0;
  overflow-wrap: anywhere;
}
.market-heading-main h1,
.market-heading-main h2 {
  margin: 0;
}
.market-heading-main h2 {
  display: flex;
  align-items: center;
  gap: 7px;
  color: #e6eef4;
  font-size: 15px;
}
.market-league,
.market-quote,
.market-analysis {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px 10px;
  color: #a8bbca;
  font-size: 12px;
}
.market-league {
  margin: 5px 0 0;
}
.market-league strong,
.market-analysis strong {
  color: #dce8f0;
}
.market-quote {
  max-width: 100%;
  border-radius: 6px;
  background: #20313d;
  padding: 8px 10px;
}
.market-quote time,
.market-analysis time {
  color: #dce8f0;
  font-variant-numeric: tabular-nums;
}
.market-quote time {
  font-weight: 600;
}
.market-meta-pill {
  display: inline-block;
  color: #b7cfda;
  font-weight: 500;
  font-size: 11px;
  background: #273f4a;
  border-radius: 4px;
  padding: 2px 6px;
}
.market-meta-warning {
  color: #ffcd9c;
}
.market-meta-pill.market-meta-warning {
  background: #493627;
}
.market-analysis {
  justify-content: space-between;
  gap: 4px 16px;
  margin: 7px 0 11px;
}
.market-empty-quote {
  margin: 0;
  color: #ffcd9c;
  font-size: 12px;
}
.econfilters {
  align-items: end;
}
.coinfilter {
  font-size: 12px;
  color: #b5c2d1;
}
.coinfilter details {
  position: relative;
  background: #202d38;
}
.coinfilter summary,
.coinfilter button {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 6px;
  cursor: pointer;
}
.coinfilter summary {
  border: 1px solid #4b5968;
}
.coinfilter details > div {
  position: absolute;
  z-index: 3;
  min-width: 145px;
  max-height: 280px;
  overflow: auto;
  background: #1c2834;
  border: 1px solid #536270;
}
.coinfilter button {
  width: 100%;
}
.coinfilter button:hover {
  background: #304654;
}
.coinfilter img,
.money img {
  height: 19px;
  width: 19px;
  object-fit: contain;
  margin: 0;
}
.low {
  display: flex !important;
  align-items: center;
  padding: 6px;
}
.warn {
  color: #ffcd9c;
}
.identity,
.money {
  display: flex;
  align-items: center;
  gap: 9px;
}
.identity {
  display: inline-flex;
  max-width: 100%;
}
.money {
  justify-content: flex-end;
  font-variant-numeric: tabular-nums;
}
.artbox {
  position: relative;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  color: #637c88;
  background: #1b252f;
  border-radius: 4px;
}
.artbox img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  background: #1b252f;
  margin: 0;
}
.identity small {
  display: block;
  margin: 2px 0 0;
  color: #95a9b7;
}
.economy table {
  width: 100%;
  border-collapse: collapse;
}
.economy th,
.economy td {
  padding: 8px;
  border-bottom: 1px solid #35424d;
}
.economy tbody tr {
  background: #202a33;
}
.economy tbody tr:nth-child(even) {
  background: #242e38;
}
.economy tbody tr:hover {
  background: #2d3e49;
}
.economy .sorted {
  background: #32424e;
}
.economy th.sorted {
  border-bottom: 2px solid #10bf9d;
}
.up {
  color: #43d4a8;
}
.down {
  color: #f09789;
}

.economy {
  background: #18212b;
}
.economy aside {
  background: #101923;
}
.economy header {
  background: #263343;
}
.econfilters {
  background: #202d3b;
  border: 1px solid #36465a;
  border-radius: 10px;
  padding: 11px 13px;
  gap: 10px;
}
.econfilters label,
.coinfilter {
  font-size: 11px;
  color: #acbccd;
}
.econfilters input:not([type='checkbox']),
.econfilters select,
.coinfilter summary {
  height: 32px;
  box-sizing: border-box;
  border: 1px solid #46566a;
  border-radius: 6px;
  background: #121d29;
  color: #e6edf5;
  padding: 5px 9px;
}
.coinfilter details {
  border-radius: 6px;
}
.coinfilter details > div {
  border-radius: 7px;
  margin-top: 4px;
  box-shadow: 0 8px 24px #090e1688;
}
.econfilters :focus-visible {
  outline: 2px solid #62cbbb;
  outline-offset: 2px;
}
.economy td.sorted {
  background: #293c48;
}
.money {
  gap: 4px;
  white-space: nowrap;
}
.money img {
  width: 17px;
  height: 17px;
}
.slash,
.near {
  color: #9fb4be;
}
.near {
  display: block;
  font-size: 10px;
  margin-top: 3px;
}
.economy th {
  background: #1c2934;
}
.economy tbody tr:hover td {
  background: #304351;
}
aside button {
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 39px;
}
.category-icon {
  width: 23px;
  height: 23px;
  flex: 0 0 23px;
  object-fit: contain;
}
.itemtip {
  position: fixed;
  z-index: 10;
  box-sizing: border-box;
  width: min(410px, calc(100vw - 16px));
  max-height: calc(100vh - 16px);
  overflow: auto;
  pointer-events: auto;
  overscroll-behavior: contain;
  background: #211c16fa;
  border: 1px solid #89714b;
  border-radius: 6px;
  box-shadow: 0 8px 32px #0009;
  padding: 13px 15px;
}
.tip-icon {
  float: right;
  width: 40px;
  height: 40px;
  object-fit: contain;
  margin-left: 8px;
}
.drop-info small {
  display: block;
}
.itemtip h3 {
  font:
    600 19px Georgia,
    serif;
  color: #f3cc87;
  margin: 0 0 3px;
}
.itemtip small,
.itemtip footer {
  color: #c5b497;
}
.itemtip p {
  margin: 4px 0;
  color: #eee1c9;
}
.tipbase,
.tipmods,
.itemtip footer {
  border-top: 1px solid #544332;
  margin-top: 8px;
  padding-top: 5px;
}
.tipbase p {
  color: #98c3ee;
}
.itemtip footer {
  font-size: 11px;
}
.open-lots {
  cursor: pointer;
}
.return {
  padding: 6px 0;
  color: #9ac9d5;
}
.tipmods b {
  color: #e4bc76;
}
.lotlist .listing-age {
  text-align: end;
  overflow-wrap: anywhere;
}
.lotlist tr:focus {
  outline: 1px solid #73c8b3;
}
header .tab {
  font-size: 13px;
  padding: 5px 12px;
  border-radius: 5px;
  background: #283748;
  color: #bcd2dc;
  -webkit-app-region: no-drag;
}
header .tab[aria-pressed='true'] {
  background: #294a49;
  color: #a6ebd8;
}
.market-item-action {
  margin: 0;
  padding: 3px 7px;
  border: 1px solid #405664;
  background: #223541;
  color: #b7d7e4;
  font-size: 0.83em;
  line-height: 1.25;
}
.market-item-action:hover,
.market-item-action:focus-visible {
  border-color: #83b9b1;
  background: #29444b;
  color: #d8f3ec;
}
@media (max-width: 800px) {
  .economy {
    grid-template-columns: 140px minmax(0, 1fr);
  }
  section {
    padding: 12px;
  }
  .econfilters {
    gap: 6px;
    padding: 8px;
  }
  .economy td,
  .economy th {
    padding: 5px;
  }
  .category-icon {
    width: 18px;
    height: 18px;
    flex-basis: 18px;
  }
  .money {
    gap: 2px;
  }
}
aside {
  overflow-y: auto;
}
.economy button:focus-visible,
.economy summary:focus-visible,
.identity:focus-visible {
  outline: 2px solid #76cbb7;
  outline-offset: -2px;
}
.window-bar .brand,
.section-nav,
.section-nav .tab {
  display: flex;
  align-items: center;
}
.brand {
  gap: 8px;
  white-space: nowrap;
  font-weight: 700;
}
.brand small {
  color: #b5c5d3;
  font-weight: 400;
}
.section-nav {
  margin-left: auto;
  gap: 2px;
  min-width: 0;
  overflow: visible;
  -webkit-app-region: drag;
}
.section-nav .tab {
  gap: 5px;
  flex: none;
  white-space: nowrap;
  padding: 6px 9px;
  background: transparent;
  color: #c7d4df;
}
.section-nav .tab img {
  width: 16px;
  height: 16px;
  object-fit: contain;
}
.section-nav .tab:hover,
.section-nav .tab:focus-visible {
  background: #34495a;
}
.section-nav .tab[aria-current='page'] {
  color: #c4f6e5;
  background: #274642;
  box-shadow: inset 0 -2px #87dbbc;
}
.close-window {
  -webkit-app-region: no-drag;
}
@media (min-width: 1001px) {
  .hub-favorites {
    display: none;
  }
}
@media (max-width: 940px) {
  .economy {
    grid-template-rows: auto minmax(0, 1fr);
  }

  .window-bar {
    flex-wrap: wrap;
    gap: 2px 6px;
    padding: 4px 10px;
  }
  .brand {
    margin-right: auto;
  }
  .section-nav {
    order: 1;
    width: 100%;
    margin: 0;
  }
}
.nav-back {
  -webkit-app-region: no-drag;
  border-radius: 5px;
  color: #d5eee7;
  padding: 2px 8px;
}
.nav-back:disabled {
  opacity: 0.35;
}
.economy > aside {
  min-height: 0;
  box-sizing: border-box;
  padding-bottom: 32px;
  scroll-padding-bottom: 24px;
  overscroll-behavior: contain;
}
.wiki-link {
  display: inline-flex;
  align-items: center;
  color: #abe0ca;
  padding: 6px 10px;
  border: 1px solid #40565e;
  border-radius: 5px;
  margin-bottom: 10px;
}
.wiki-link {
  display: block;
  width: fit-content;
  margin-block: 6px;
}
</style>

<style scoped>
.tip-actions {
  display: flex;
  justify-content: flex-end;
  clear: both;
  margin-top: 8px;
}
.tip-actions .wiki-link {
  margin: 0;
}
.exchange img {
  width: 18px;
  height: 18px;
  vertical-align: middle;
  object-fit: contain;
  margin: 0 4px;
}
.exchange small {
  display: block;
  color: #a7bdc8;
  font-size: 11px;
}
.exchange td {
  font-variant-numeric: tabular-nums;
}
.itemtip mark {
  background: #624e2c;
  color: #fff1c9;
  border-radius: 2px;
}
.econfilters .mod-text-search {
  min-width: 95px;
  max-width: 155px;
}
.economy > aside {
  min-height: 0;
  box-sizing: border-box;
  padding-bottom: 32px;
  scroll-padding-bottom: 24px;
  overscroll-behavior: contain;
}
.wiki-link {
  display: inline-flex;
  align-items: center;
  color: #abe0ca;
  padding: 6px 10px;
  border: 1px solid #40565e;
  border-radius: 5px;
  margin-bottom: 10px;
}
</style>
