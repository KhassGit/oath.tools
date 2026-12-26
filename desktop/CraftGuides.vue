<script setup>
import { baseFamilyOf, gripOf } from './guides/baseFamilies.mjs';
import WikiTable from './guides/WikiTable.vue';
import WikiDropSourceList from './guides/WikiDropSourceList.vue';
import WikiItemDropRoutes from './guides/WikiItemDropRoutes.vue';
import './guides/wikiLayout.css';
import UniqueFacts from './guides/UniqueFacts.vue';
import { formatUniqueMod, hasDisplayableUniqueMod } from './guides/formatUniqueMod.mjs';
function previewLines(g) {
  if (g.uniqueId) {
    const terms = normalizeWikiSearch(query.value).trim().split(/\s+/).filter(Boolean);
    const item = variantsById.get(g.uniqueId);
    const mods = (item?.lines || []).filter(hasDisplayableUniqueMod).map(formatUniqueMod);
    const matches = (line) =>
      terms.length && terms.every((term) => normalizeWikiSearch(line).includes(term));
    const implicit = baseById.get(item?.base)?.implicit?.find(matches);
    return [
      ...(implicit
        ? [msg('Base implicit|Свойство базы|基底固有词缀|베이스 고정 속성') + ' · ' + implicit]
        : []),
      ...mods.filter(matches),
      ...mods.filter((line) => !matches(line)),
    ].filter(Boolean);
  }
  if (g.group === 'runes' || g.group === 'jewels')
    return g.rows
      .filter(([k]) => k.startsWith('Weapon|') || k.startsWith('Armour|'))
      .map(([k, v]) => msg(k) + ' · ' + msg(v));
  if (g.group === 'dwarfRunes') return g.rows.slice(1).map(([k, v]) => k.replace(/\bX\b/g, v));
  const lead = [
    g.preview,
    g.desc,
    g.outcome,
    g.paragraphs?.[0],
    g.notes?.[0]?.[1],
    g.ingredients,
    g.uses,
  ].find((v) => typeof v === 'string' && v.trim());
  if (lead) return [msg(lead)];
  const facts = Object.entries(g.stats || {}).filter(
    ([, v]) => typeof v === 'string' || typeof v === 'number',
  );
  if (facts.length)
    return [
      facts
        .slice(0, 3)
        .map(([k, v]) => k.replace(/([a-z])([A-Z])/g, '$1 $2') + ' · ' + v)
        .join(' · '),
    ];
  if (g.rows?.length) return [g.rows[0].map((v) => msg(String(v))).join(' · ')];
  return g.recipe && msg(g.recipe) !== msg(g.title) ? [msg(g.recipe)] : [];
}
import sigilIcons from './personal/sigilIcons.json';
function sigilArt(name) {
  const file = sigilIcons[name] || sigilIcons['Sigil of ' + name];
  return file && './sigil-art/' + file + '.webp';
}
import {
  computed,
  ref,
  watch,
  nextTick,
  shallowRef,
  onMounted,
  onBeforeUnmount,
  onActivated,
  onDeactivated,
} from 'vue';
import { locale, t } from './locale';
import PatchHistory from './guides/PatchHistory.vue';
import WikiCardPatchHistory from './guides/WikiCardPatchHistory.vue';
import { wikiCardPatchHistory, wikiPatchTarget } from './guides/wikiCardPatchHistory.mjs';
import PatchArchiveComparison from './guides/PatchArchiveComparison.vue';
import {
  createPatchArchiveFeed,
  archiveAppliesToArticle,
  fetchExactPatchArchive,
  missingExactArticlePatch,
  fetchPreviousPatchArchives,
  parsePatchArchive,
  patchArchiveForArticle,
} from './guides/patchArchiveFeed.mjs';
import bundledArchiveJson from './guides/patch-archive-102-103.json';
import bundledCardArchiveJson from './guides/patch-archive-card-history.json';
import { patchDataWithoutNotes } from './guides/patchDataStatus.mjs';
import { createOfficialPatchStatus } from './guides/officialPatchClient.mjs';
import PatchNote from './guides/PatchNote.vue';
import { patchNotes, sortPatchHistory } from './guides/patchNotes.mjs';
import {
  createPatchFeed,
  mergePatchFeed,
  findPatchArticle,
  canonicalPatchId,
} from './guides/patchFeedClient.mjs';
import { patchFeedConfig } from './guides/patchFeedConfig.mjs';
import WikiHome from './guides/WikiHome.vue';
import BasePreview from './guides/BasePreview.vue';
import {
  categories,
  groups,
  findGuides,
  normalizeWikiSearch,
  translate,
} from './guides/catalog.mjs';
import {
  database,
  codexRedirects,
  uniquePages,
  forgeLabs,
  cubeWorkshops,
  sessionRecipes,
  materialRecipes,
  currenciesFor,
  recordFor,
  movedBossArticle,
  cubeRecords,
} from './guides/craftingDatabase.js';
import WikiPrice from './guides/WikiPrice.vue';
import { itemIcon } from './marketArt';
import cubeItems from './guides/cubeItems.json';
import { uniqueTooltip } from './guides/uniqueTooltip';
import LadderTooltip from './LadderTooltip.vue';
const rewardTip = ref(null);
const uniqueByName = new Map(
  cubeItems.uniques.filter((item) => !item.id.endsWith('_primal')).map((item) => [item.name, item]),
);
import StatSourceTable from './guides/StatSourceTable.vue';
import PassiveSourceLink from './guides/PassiveSourceLink.vue';
import WikiPassiveMap from './guides/WikiPassiveMap.vue';
import {
  findPassiveBookmark,
  passiveBookmarkId,
  passiveSourceTargets,
} from './guides/passiveWikiEntries.mjs';
const passiveTargets = passiveSourceTargets(database);
const passiveLinks = (rows, row) =>
  passiveTargets(rows?.get(row), row[0], row[1] === '—' ? '' : row[1]);
const statPages = new Map(
  database
    .filter(
      (g) =>
        ['bases', 'uniqueItems', 'materials'].includes(g.category) || g.id?.startsWith('socket-'),
    )
    .map((g) => [g.id, g]),
);
const damageTargets = new Map(
  database.map((entry) => [
    (entry.category === 'gems' ? entry.group : entry.category) + ':' + entry.id,
    entry,
  ]),
);
function damageTarget(table, row) {
  return damageTargets.get(
    (table.targetGroups?.get(row) || table.group) + ':' + table.targets?.get(row),
  );
}
function statPage(name) {
  return statPages.get(article.value.statTargets[name]);
}
function showStatItem(event, row, entry) {
  if (event.type === 'focus') {
    const target = event.currentTarget;
    requestAnimationFrame(() => {
      if (document.activeElement === target) showStatItem({ currentTarget: target }, row, entry);
    });
    return;
  }
  if (entry.uniqueId) return showReward(event, row[0], entry.uniqueId);
  rewardTip.value.show(event.currentTarget, {
    title: msg(entry.title),
    imageSrc: entry.imageSrc,
    kind: msg(categories[entry.category]),
    imp: baseById.get(entry.id)?.implicit || row.slice(1).filter((cell) => cell !== '—'),
  });
}
const curseGemGroups = [
  [
    'Curse gems|Камни проклятий|诅咒技能宝石|저주 스킬 젬',
    database.filter((g) => g.group === 'active' && g.tags?.includes('Curse')),
  ],
  [
    'Supports with curse effects|Камни поддержки с эффектами проклятий|具有诅咒效果的辅助宝石|저주 효과가 있는 보조 젬',
    database.filter((g) => g.group === 'support' && /\b(woes?|curses?|sentences?)\b/i.test(g.desc)),
  ],
];
const baseById = new Map(cubeItems.bases.map((base) => [base.id, base]));
function rewardItem(name, variant) {
  const item = variantsById.get(variant) || uniqueByName.get(name);
  return item ? [item.base, item.id] : props.uniqueIndex?.get(name);
}
const variantsById = new Map(cubeItems.uniques.map((item) => [item.id, item]));
function showReward(event, name, variant) {
  const item = variantsById.get(variant) || uniqueByName.get(name);
  const [base, uid] = item ? [item.base, item.id] : rewardItem(name);
  rewardTip.value.show(
    event.currentTarget,
    uniqueTooltip(
      item,
      base,
      uid,
      uniquePages.get(uid)?.title || name,
      msg('Unique|Уникальный предмет'),
    ),
  );
}
function openReward(name, variant) {
  const item = variantsById.get(variant);
  rewardTip.value.close();
  const page = uniquePages.get(item?.id);
  if (page) return follow(page);
  emit('open-unique', item ? [item.base, item.id] : rewardItem(name), article.value);
}
import EntryArt from './guides/EntryArt.vue';
import uniqueDrops from './uniqueDrops.json';
import CoreRewards from './guides/CoreRewards.vue';
import { wikiStatus } from './guides/wikiStatus';
import GuardianRoll from './guides/GuardianRoll.vue';
import PinnacleLocation from './guides/PinnacleLocation.vue';
import RaidLocations from './guides/RaidLocations.vue';
import GameEntry from './guides/GameEntry.vue';
import ForgeReference from './guides/ForgeReference.vue';
import GuideArticle from './guides/GuideArticle.vue';
import RivenPool from './guides/RivenPool.vue';
import CraftKeywords from './guides/CraftKeywords.vue';
import MaterialSession from './guides/MaterialSession.vue';
import CraftSession from './guides/CraftSession.vue';
import IdolSimulator from './guides/IdolSimulator.vue';
import SigilSession from './guides/SigilSession.vue';
import PracticeCube from './guides/PracticeCube.vue';
const rewardArt = {
  Gold: 'currency/gold.png',
  Idols: 'market-art/i_idol_pebble.webp',
  Runes: 'market-art/i_rune_gebo_r64.webp',
  Weapons: 'market-art/i_ct_duel_sword1h_9.webp',
  Armour: 'market-art/i_arm_brigandine_3_helm.webp',
  Jewellery: 'market-art/i_jwl_citrine_amulet.webp',
  Jewels: 'currency/sunstone.png',
  Resources: 'currency/whetstone.png',
  'Dust Hoard': 'mechanics/catacombs.webp',
  Red: 'mechanics/boss.webp',
  Core: 'mechanics/core.webp',
};
const props = defineProps({
  initialGuide: { type: Object, default: undefined },
  uniqueIndex: Map,
  marketRows: { type: Array, default: undefined },
  priceSource: { type: String, default: undefined },
  exchange: { type: Object, default: undefined },
});
const emit = defineEmits(['open-unique', 'builds']);
const marketPrices = computed(() => {
  const prices = new Map();
  for (const row of props.marketRows || []) {
    if (!(row[5] > 0 && row[7] > 0)) continue;
    const key = row[1] ? 'unique:' + row[1] : 'base:' + row[0];
    const previous = prices.get(key);
    if (!previous || row[7] > previous[7]) prices.set(key, row);
  }
  return prices;
});
function priceFor(record, variant) {
  if (typeof record === 'string') {
    const item = rewardItem(record, variant);
    return item && marketPrices.value.get('unique:' + item[1]);
  }
  if (record?.uniqueId) return marketPrices.value.get('unique:' + record.uniqueId);
  if (!record || !['materials', 'bases', 'currency', 'gems'].includes(record.category)) return;
  if (record.group === 'dwarfRunes') return marketPrices.value.get('unique:' + record.id);
  return marketPrices.value.get('base:' + String(record.id).replace(/^socket-/, ''));
}
const articlePrice = computed(() => priceFor(article.value));
const noteIcons = [
  'mechanics/world.webp',
  'mechanics/boss.webp',
  'currency/oathshard.png',
  'mechanics/core.webp',
];
const mode = ref('database');
const idolMode = ref('idol');

const modes = {
  database: 'Database|База знаний|资料库|데이터베이스',
  forge: 'Forge simulator|Симулятор кузницы|熔炉模拟器|대장간 시뮬레이터',
  cube: 'Cube simulator|Симулятор куба|魔方模拟器|큐브 시뮬레이터',
};
function localPatchStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}
const feedSnapshot = shallowRef(null);
const patchFeed = createPatchFeed({
  config: patchFeedConfig,
  storage: localPatchStorage(),
  onChange: (snapshot) => {
    feedSnapshot.value = snapshot;
  },
});
feedSnapshot.value = patchFeed.snapshot();
const bundledArchive = parsePatchArchive(bundledArchiveJson);
const bundledCardArchives = bundledCardArchiveJson.map(parsePatchArchive);
const newestBundledCardArchive = bundledCardArchives.at(-1) || bundledArchive;
const archivedFeedSnapshot = shallowRef(null);
const archiveComparison = computed(() => {
  const snapshot = archivedFeedSnapshot.value;
  return snapshot?.to.build >= newestBundledCardArchive.to.build
    ? snapshot
    : newestBundledCardArchive;
});
const patchArchiveFeed = createPatchArchiveFeed({
  storage: localPatchStorage(),
  onChange: (snapshot) => {
    archivedFeedSnapshot.value = snapshot;
  },
});
archivedFeedSnapshot.value = patchArchiveFeed.snapshot();
const patchArticles = computed(() => mergePatchFeed(patchNotes, feedSnapshot.value));
const latestPatchNoteId = computed(() => sortPatchHistory(patchArticles.value)[0]?.id || '');
const officialPatchSnapshot = shallowRef(null);
const officialPatch = createOfficialPatchStatus({
  storage: localPatchStorage(),
  onChange: (snapshot) => {
    officialPatchSnapshot.value = snapshot;
  },
});
officialPatchSnapshot.value = officialPatch.snapshot();
const unseenPatchData = computed(() =>
  patchDataWithoutNotes(officialPatchSnapshot.value, patchArticles.value),
);
const wikiDatabase = computed(() =>
  feedSnapshot.value?.patches.length
    ? [...patchArticles.value, ...database.filter((entry) => entry.category !== 'patchNotes')]
    : database,
);
const guides = computed(() =>
  mode.value === 'database'
    ? wikiDatabase.value
    : mode.value === 'forge'
      ? forgeLabs
      : cubeWorkshops,
);
const navArt = {
  patchNotes: 'currency/oathshard.png',
  itemTypes: 'market-art/i_arm_brigandine_3_helm.webp',
  damageTypes: 'currency/oathshard.png',
  characterStats: 'currency/oathshard.png',
  passiveNodes: 'currency/oathshard.png',
  codex: 'currency/oathshard.png',
  flasks: 'wiki-nav/flasks.svg',
  bestiary: 'wiki-nav/bestiary.svg',
  database: 'tray.png',
  gems: 'currency/sunstone.png',
  bases: 'market-art/i_arm_brigandine_3_helm.webp',
  sigils: 'currency/oathshard.png',
  cube: 'wiki-nav/cube.svg',
  forge: 'currency/forgeheart.png',
  currency: 'currency/gloomsilver.png',
  activities: 'mechanics/world.webp',
  mechanics: 'mechanics/oathborn.webp',
  bosses: 'mechanics/boss.webp',
  loot: 'mechanics/catacombs.webp',
  idols: 'market-art/i_idol_pebble.webp',
  gear: 'market-art/i_arm_brigandine_3_helm.webp',
  uniques: 'mechanics/core.webp',
  uniqueItems: 'market-art/p_u_the_third_thunder.webp',
  materials: 'market-art/i_rune_gebo_r64.webp',
};
const shelves = [
  {
    title: 'Codex|Кодекс|百科|도감',
    ids: ['patchNotes', 'codex', 'characterStats', 'damageTypes', 'passiveNodes'],
  },
  {
    title: 'Items & skills|Предметы и умения|物品与技能|아이템과 스킬',
    ids: [
      'gems',
      'itemTypes',
      'bases',
      'uniqueItems',
      'gear',
      'uniques',
      'idols',
      'materials',
      'currency',
      'flasks',
    ],
  },
  {
    title: 'Maps & encounters|Карты и встречи|地图与遭遇|지도와 전투',
    ids: ['sigils', 'activities', 'mechanics', 'bosses', 'bestiary', 'loot'],
  },
  { title: 'Crafting|Крафт|制作|제작', ids: ['forge', 'cube'] },
];
const sections = computed(() =>
  shelves
    .map((shelf) => ({
      ...shelf,
      ids: shelf.ids.filter((id) => guides.value.some((g) => g.category === id)),
    }))
    .filter((shelf) => shelf.ids.length),
);
const category = ref(''),
  group = ref(''),
  query = ref(''),
  article = ref(
    props.initialGuide && !props.initialGuide.bookmark ? recordFor(props.initialGuide) : null,
  );
const damageTables = new Map();
const itemTable = ref(null);
const passiveTable = ref(null);
const tableSearchInput = ref(null);
const tableQuery = ref('');
const tableBoss = ref('');
watch(article, () => {
  tableQuery.value = '';
  tableBoss.value = '';
});
const bossNames = (row) => {
  const ids = article.value?.variants?.[JSON.stringify(row)] || [];
  const sources = ids.flatMap((id) => uniqueDrops[id]?.sources || []);
  return (sources.length ? sources : [String(row[1] || '')]).map((s) => s.split(' · ')[0]);
};
const tableBosses = computed(() =>
  article.value?.id === 'boss-drops'
    ? [...new Set(article.value.rows.flatMap(bossNames))].sort()
    : [],
);
const tableRows = computed(() => {
  const page = article.value;
  const terms = normalizeWikiSearch(tableQuery.value).trim().split(/\s+/).filter(Boolean);
  return (page?.rows || []).filter((row) => {
    if (tableBoss.value && !bossNames(row).includes(tableBoss.value)) return false;
    if (!terms.length) return true;
    const ids = page.variants?.[JSON.stringify(row)] || [];
    const text = normalizeWikiSearch(
      [
        ...row.map((cell) => msg(String(cell))),
        ...(page.statTargets
          ? page.headers.filter((_, i) => i > 0 && row[i] && row[i] !== '—')
          : []),
        ...ids.map((id) => uniquePages.get(id)?.title || ''),
      ].join(' '),
    );
    return terms.every((term) => text.includes(term));
  });
});
const subgroups = computed(() => {
  const firstEntries = new Map();
  for (const entry of guides.value) {
    if (entry.category === category.value && !firstEntries.has(entry.group))
      firstEntries.set(entry.group, entry);
  }
  return firstEntries;
});
const relatedArticle = computed(
  () => article.value?.relatedGuide && database.find((g) => g.id === article.value.relatedGuide),
);
const activityLinks = computed(() =>
  database.filter(
    (g) =>
      g.id !== article.value?.relatedGuide &&
      (article.value?.related?.includes(g.id) || g.related?.includes(article.value?.id)) &&
      !(g.uniqueId && article.value.damageTables?.some((table) => table.group === 'uniqueItems')),
  ),
);
const searchInput = ref(null),
  content = ref(null);
const msg = (text) => translate(text, locale.value);
const selectedTag = ref('');
const baseFamily = ref('');
const weaponGrip = ref('');
const baseRows = computed(() =>
  category.value === 'bases'
    ? guides.value.filter((entry) => entry.category === 'bases' && entry.group === group.value)
    : [],
);
const baseFamilies = computed(() => [...new Set(baseRows.value.map(baseFamilyOf).filter(Boolean))]);
const grips = computed(() => [
  ...new Set(
    baseRows.value.filter((entry) => baseFamilyOf(entry) === baseFamily.value).map(gripOf),
  ),
]);
function selectBase(family, grip = '') {
  browse('bases', group.value);
  baseFamily.value = family;
  weaponGrip.value = grip;
}
const showPatchHistory = computed(
  () => mode.value === 'database' && category.value === 'patchNotes',
);
const previousCardArchives = shallowRef([]);
const previousArticleArchives = shallowRef([]);
const wikiActive = ref(false);
const articleArchive = computed(() =>
  patchArchiveForArticle(article.value, [
    archiveComparison.value,
    ...previousArticleArchives.value,
    ...previousCardArchives.value,
    ...bundledCardArchives,
    bundledArchive,
  ]),
);
const missingPastPatch = computed(() => {
  if (!wikiActive.value || mode.value !== 'database') return null;
  return missingExactArticlePatch(
    article.value,
    articleArchive.value,
    newestBundledCardArchive.to.build,
    archiveComparison.value.to.build,
  );
});
watch(
  missingPastPatch,
  (build, _, onCleanup) => {
    if (build === null) return;
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    void fetchExactPatchArchive(build, { signal: controller.signal }).then((snapshot) => {
      if (snapshot && !controller.signal.aborted)
        previousArticleArchives.value = [...previousArticleArchives.value, snapshot].slice(-12);
    });
  },
  { immediate: true },
);
const patchVisible = computed(
  () =>
    mode.value === 'database' &&
    (article.value ? article.value.category === 'patchNotes' : showPatchHistory.value),
);
const cardPatchTarget = computed(() => mode.value === 'database' && wikiPatchTarget(article.value));
const cardHistory = computed(() =>
  wikiCardPatchHistory(article.value, [
    archiveComparison.value,
    ...previousArticleArchives.value,
    ...previousCardArchives.value,
    ...bundledCardArchives,
    bundledArchive,
  ]),
);
watch([() => Boolean(cardPatchTarget.value), archiveComparison], ([show, newest], _, onCleanup) => {
  if (!show || newest.from.build <= newestBundledCardArchive.to.build) return;
  if (previousCardArchives.value[0]?.to.build === newest.from.build) return;
  const controller = new AbortController();
  onCleanup(() => controller.abort());
  void fetchPreviousPatchArchives(newest, newestBundledCardArchive, {
    signal: controller.signal,
  }).then((snapshots) => {
    if (!controller.signal.aborted && snapshots.length) previousCardArchives.value = snapshots;
  });
});
function syncPatchFeed() {
  const visible = wikiActive.value && !document.hidden;
  for (const [feed, enabled] of [
    [patchFeed, patchVisible.value],
    [officialPatch, patchVisible.value],
    [patchArchiveFeed, patchVisible.value || cardPatchTarget.value],
  ]) {
    if (visible && enabled) feed.activate();
    else feed.deactivate();
  }
}
function activateWiki() {
  wikiActive.value = true;
  syncPatchFeed();
}
const patchFeedOnline = () => {
  patchFeed.networkOnline();
  patchArchiveFeed.networkOnline();
};
onMounted(() => {
  document.addEventListener('visibilitychange', syncPatchFeed);
  window.addEventListener('online', patchFeedOnline);
  activateWiki();
});
onActivated(activateWiki);
onDeactivated(() => {
  wikiActive.value = false;
  syncPatchFeed();
});
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', syncPatchFeed);
  window.removeEventListener('online', patchFeedOnline);
  wikiActive.value = false;
  syncPatchFeed();
});
watch([patchVisible, cardPatchTarget], syncPatchFeed);
const results = computed(() => {
  const matches = findGuides(guides.value, category.value, group.value, query.value).filter(
    (entry) =>
      (!baseFamily.value || baseFamilyOf(entry) === baseFamily.value) &&
      (!weaponGrip.value || gripOf(entry) === weaponGrip.value),
  );
  if (showPatchHistory.value) return sortPatchHistory(matches);
  return selectedTag.value ? matches.filter((g) => g.tags?.includes(selectedTag.value)) : matches;
});
const limit = ref(48);
watch([category, group, query, mode, baseFamily, weaponGrip], () => {
  limit.value = 48;
});
const all = computed(() => modes[mode.value]);
const baseScope = computed(() =>
  [baseFamily.value, weaponGrip.value].filter(Boolean).map(msg).join(' · '),
);
const search = computed(() => {
  const scope = groups[group.value] || categories[category.value];
  if (scope)
    return (
      msg('Search in|Поиск в разделе|搜索范围|검색 범위') + ' · ' + (baseScope.value || msg(scope))
    );
  if (mode.value === 'database')
    return msg(
      'Search items, passives, stats or mechanics|Поиск предметов, пассивок, статов и механик|搜索物品、天赋、属性或机制|아이템, 패시브, 능력치, 메커니즘 검색',
    );
  return msg(
    'Search by task, recipe or material|Поиск по задаче, рецепту или материалу|搜索任务、配方或材料|목표, 레시피 또는 재료 검색',
  );
});
const trail = [];
let pendingPatchBookmark;
const tagHistory = [];
function showTag(tag) {
  tagHistory.push({
    entry: article.value,
    category: category.value,
    group: group.value,
    query: query.value,
    tag: selectedTag.value,
    family: baseFamily.value,
    grip: weaponGrip.value,
    trail: trail.splice(0),
    limit: limit.value,
  });
  category.value = article.value.category;
  group.value = '';
  query.value = '';
  baseFamily.value = weaponGrip.value = '';
  selectedTag.value = tag;
  article.value = null;
  nextTick(() => content.value?.focus());
}
function follow(entry) {
  if (!entry || entry === article.value) return;
  if (article.value) {
    trail.push({
      entry: article.value,
      query: tableQuery.value,
      boss: tableBoss.value,
      scroll: content.value?.scrollTop || 0,
      openGroups: Array.from(
        content.value?.querySelectorAll('tbody details') || [],
        (el) => el.open,
      ),
      damageTables: Array.from(damageTables, ([group, table]) => [group, table.snapshot()]),
      itemTable: itemTable.value?.snapshot(),
      passiveTable: passiveTable.value?.snapshot(),
      articleLink: document.activeElement?.dataset.articleLink,
      gemId: document.activeElement?.dataset.gemId,
      tableButton: Array.from(content.value?.querySelectorAll('tbody button') || []).indexOf(
        document.activeElement,
      ),
    });
  }
  read(entry);
}
function browse(cat = '', sub = '') {
  pendingPatchBookmark = undefined;
  trail.length = 0;
  tagHistory.length = 0;
  baseFamily.value = weaponGrip.value = '';
  selectedTag.value = '';
  category.value = cat;
  group.value = sub;
  article.value = null;
}
function stepBack() {
  if (article.value && trail.length) {
    const origin = trail.pop();
    read(origin.entry);
    nextTick(() => {
      for (const [group, state] of origin.damageTables) damageTables.get(group)?.restore(state);
      if (origin.itemTable) itemTable.value?.restore(origin.itemTable);
      if (origin.passiveTable) passiveTable.value?.restore(origin.passiveTable);
      tableQuery.value = origin.query;
      tableBoss.value = origin.boss;
      nextTick(() => {
        content.value?.querySelectorAll('tbody details').forEach((el, index) => {
          el.open = Boolean(origin.openGroups[index]);
        });
        const originButton = origin.articleLink
          ? content.value?.querySelector(
              '[data-article-link="' + CSS.escape(origin.articleLink) + '"]',
            )
          : origin.gemId
            ? content.value?.querySelector('[data-gem-id="' + CSS.escape(origin.gemId) + '"]')
            : content.value?.querySelectorAll('tbody button')[origin.tableButton];
        originButton?.focus({ preventScroll: true });
        if (content.value) content.value.scrollTop = origin.scroll;
      });
    });
  } else if (article.value) {
    const index = results.value.findIndex(atEntry);
    article.value = null;
    nextTick(() => {
      const selector = showPatchHistory.value ? '.patch-history-entry' : '.guide-card';
      const card = content.value?.querySelectorAll(selector)[index];
      (card || searchInput.value)?.focus();
    });
  } else if (tagHistory.length) {
    const origin = tagHistory.pop();
    category.value = origin.category;
    group.value = origin.group;
    query.value = origin.query;
    baseFamily.value = origin.family;
    weaponGrip.value = origin.grip;
    selectedTag.value = origin.tag;
    trail.push(...origin.trail);
    read(origin.entry);
    nextTick(() => {
      limit.value = origin.limit;
    });
  } else if (weaponGrip.value) selectBase(baseFamily.value);
  else if (baseFamily.value) browse(category.value, group.value);
  else if (group.value) browse(category.value);
  else if (category.value) browse();
  else if (mode.value !== 'database') switchMode('database');
  else return false;
  return true;
}
const entryId = (entry) => entry?.id || entry?.recipe || '';
const atEntry = (entry) =>
  passiveBookmarkId(article.value) === passiveBookmarkId(entry) &&
  article.value?.category === entry.category &&
  article.value?.group === entry.group;
const bookmark = computed(() => {
  const cat = article.value?.category || category.value;
  const grp = article.value?.group || group.value;
  return {
    route:
      mode.value === 'database' && !cat && !grp && !article.value
        ? { section: 'guides' }
        : {
            section: 'guides',
            wiki: {
              mode: mode.value,
              category: cat,
              group: grp,
              id: passiveBookmarkId(article.value),
              ...(!article.value && baseFamily.value
                ? { family: baseFamily.value.split('|')[0] }
                : {}),
              ...(!article.value && weaponGrip.value
                ? { grip: weaponGrip.value.split('|')[0] }
                : {}),
            },
          },
    title: article.value
      ? msg(article.value.title)
      : baseScope.value || msg(groups[grp] || categories[cat] || modes[mode.value]),
    icon:
      article.value?.imageSrc ||
      (article.value?.icon ? './market-art/' + article.value.icon + '.webp' : '') ||
      './' + (navArt[cat] || navArt[mode.value] || 'tray.png'),
  };
});
defineExpose({ stepBack, atEntry, bookmark, patchVisible });
function currentPatch(guide, articles = patchArticles.value) {
  return findPatchArticle(articles, { category: 'patchNotes', id: canonicalPatchId(guide) });
}
function read(guide) {
  pendingPatchBookmark = undefined;
  if (guide?.category === 'patchNotes') {
    guide = currentPatch(guide);
    if (!guide) {
      browse('patchNotes');
      return;
    }
  }
  idolMode.value = 'idol';
  article.value = guide;
  nextTick(() => content.value?.focus());
}
function switchMode(next, entry = null) {
  mode.value = next;
  query.value = '';
  browse();
  if (entry) read(entry);
}
const labEntry = computed(() =>
  article.value?.category === 'forge'
    ? forgeLabs.find((g) => g.id === article.value.id)
    : cubeWorkshops.find((g) => g.recipe === article.value?.recipe),
);
function openRecord(g) {
  switchMode('database', recordFor(g));
}
const scrollArticle = computed(() =>
  article.value?.category === 'patchNotes' ? canonicalPatchId(article.value) : article.value,
);
watch([scrollArticle, category, group, baseFamily, weaponGrip, query], () => {
  if (content.value) content.value.scrollTop = 0;
});
watch(
  () => props.initialGuide?.bookmark,
  (mark) => {
    if (!mark) return;
    mode.value = mark.mode;
    query.value = '';
    limit.value = 48;
    const patch = mark.mode === 'database' && findPatchArticle(patchArticles.value, mark);
    browse(patch ? patch.category : mark.category, patch ? '' : mark.group);
    if (patch) {
      article.value = patch;
      return;
    }
    const moved = mark.mode === 'database' && movedBossArticle(mark.category, mark.id);
    if (moved) {
      browse(moved.category, moved.group);
      article.value = moved;
      return;
    }
    if (mark.mode === 'database' && mark.category === 'patchNotes' && mark.id) {
      pendingPatchBookmark = mark;
    }
    if (mark.family && mark.category === 'bases' && !mark.id) {
      baseFamily.value =
        baseFamilies.value.find((label) => label.split('|')[0] === mark.family) || '';
      if (baseFamily.value && mark.group === 'MainHand' && mark.grip)
        weaponGrip.value = grips.value.find((label) => label.split('|')[0] === mark.grip) || '';
    }
    const id = (mark.category === 'codex' && codexRedirects.get(mark.id)) || mark.id;
    const entry =
      mark.category === 'passiveNodes'
        ? findPassiveBookmark(guides.value, id)
        : id && guides.value.find((g) => entryId(g) === id && g.category === mark.category);
    if (entry) article.value = entry;
  },
  { immediate: true },
);
watch(patchArticles, (articles) => {
  if (article.value?.category === 'patchNotes') {
    const corrected = currentPatch(article.value, articles);
    if (corrected) article.value = corrected;
    else browse('patchNotes');
    return;
  }
  if (!pendingPatchBookmark || article.value || !showPatchHistory.value) return;
  const patch = findPatchArticle(articles, pendingPatchBookmark);
  if (patch) read(patch);
});
const navExpanded = ref(false);
const navToggle = ref(null);
async function selectNav(event) {
  const button = event.target.closest('button');
  if (!navExpanded.value || !button) return;
  await nextTick();
  if (category.value === 'bases' && button.nextElementSibling?.matches('.subnav, .base-families'))
    return;
  navExpanded.value = false;
  nextTick(() => content.value?.focus());
}
function dismissNav(event) {
  if (!navExpanded.value || !navToggle.value?.offsetWidth) return;
  event.stopPropagation();
  navExpanded.value = false;
  navToggle.value.focus();
}
</script>
<template>
  <div class="guide-library" :class="{ expanded: navExpanded }" @keydown.esc="dismissNav">
    <button
      ref="navToggle"
      class="wiki-nav-toggle"
      type="button"
      aria-controls="wiki-navigation"
      :aria-expanded="navExpanded"
      @click="navExpanded = !navExpanded"
    >
      {{ msg('Wiki sections|Разделы вики|百科分类|위키 분류') }}
      <span aria-hidden="true">{{ navExpanded ? '▴' : '▾' }}</span>
    </button>
    <aside id="wiki-navigation" class="guide-nav" :aria-label="t('Вики')" @click="selectNav">
      <h2>{{ t('Вики') }}</h2>

      <button
        class="nav-counted"
        :aria-pressed="mode === 'database' && !category && !article"
        @click="switchMode('database')"
      >
        <img :src="navArt.database" alt="" /><span>{{
          msg('Wiki home|Главная вики|百科首页|위키 홈')
        }}</span
        ><small>{{ wikiDatabase.length }}</small>
      </button>
      <div class="sim-tools">
        <small>{{ msg('Simulators|Симуляторы|模拟器|시뮬레이터') }}</small>
        <div>
          <button
            v-for="id in ['forge', 'cube']"
            :key="id"
            :aria-pressed="mode === id"
            @click="switchMode(id)"
          >
            <img :src="navArt[id]" alt="" />{{ msg(categories[id]) }}
          </button>
        </div>
      </div>
      <button v-if="mode !== 'database' && (category || article)" @click="browse()">
        {{ msg('All recipes|Все рецепты|全部配方|모든 레시피') }}
      </button>
      <section
        v-for="shelf in mode === 'database'
          ? sections
          : [{ title: mode, ids: sections.flatMap((s) => s.ids) }]"
        :key="shelf.title"
        class="wiki-shelf"
      >
        <h3>
          {{
            mode === 'database'
              ? msg(shelf.title)
              : msg('Recipe filters|Фильтры рецептов|配方筛选|레시피 필터')
          }}
        </h3>
        <div v-for="key in shelf.ids" :key="key" class="branch">
          <button
            class="nav-counted"
            :aria-expanded="category === key"
            :aria-pressed="category === key && !group"
            @click="browse(key)"
          >
            <img :src="navArt[key]" alt="" /><span>{{ msg(categories[key]) }}</span>
            <small>{{ guides.filter((g) => g.category === key).length }}</small>
          </button>
          <div v-if="category === key" class="subnav">
            <template v-for="[sub, entry] in subgroups" :key="sub">
              <button
                :aria-pressed="group === sub && !baseFamily"
                :aria-expanded="
                  key === 'bases' &&
                  ['MainHand', 'OffHand', 'Idol', 'Chest', 'Gloves', 'Boots', 'Helm'].includes(sub)
                    ? group === sub
                    : undefined
                "
                @click="browse(key, sub)"
              >
                <EntryArt class="subgroup-icon" :entry="entry" />{{ msg(groups[sub]) }}
              </button>
              <div
                v-if="key === 'bases' && sub === group && baseFamilies.length"
                class="base-families"
              >
                <template v-for="family in baseFamilies" :key="family">
                  <button
                    :aria-expanded="group === 'MainHand' ? baseFamily === family : undefined"
                    :aria-pressed="baseFamily === family && !weaponGrip"
                    @click="selectBase(family)"
                  >
                    {{ msg(family) }}
                  </button>
                  <div v-if="group === 'MainHand' && baseFamily === family" class="base-families">
                    <button
                      v-for="grip in grips"
                      :key="grip"
                      :aria-pressed="weaponGrip === grip"
                      @click="selectBase(family, grip)"
                    >
                      {{ msg(grip) }}
                    </button>
                  </div>
                </template>
              </div>
            </template>
          </div>
        </div>
      </section>
    </aside>
    <section ref="content" class="guide-content" tabindex="-1">
      <div
        v-if="
          wikiStatus.publicPassives ||
          !wikiStatus.verified ||
          wikiStatus.publicPassiveNodes?.rulesVersion === 2
        "
        class="wiki-data-status"
        role="status"
      >
        <p v-if="wikiStatus.publicPassives" class="wiki-data-meta">
          <strong>{{ msg('Passive data|Данные пассивок|天赋数据|패시브 데이터') }}</strong>
          <span>
            {{ msg('Patch|Патч|补丁|패치') }} {{ wikiStatus.publicPassives.build
            }}<template v-if="wikiStatus.publicPassives.hotfix">
              · {{ msg('Hotfix|Хотфикс|热修复|핫픽스') }}
              {{ wikiStatus.publicPassives.hotfix }}</template
            >
          </span>
          <span>Broken Oath API</span>
          <span v-if="wikiStatus.publicPassives.channelSnapshot">
            {{ msg('Wiki snapshot|Снимок вики|百科快照|위키 스냅샷') }}
          </span>
          <span v-if="wikiStatus.publicPassives.bundled">
            {{ msg('Bundled copy|Встроенная копия|内置副本|내장 사본') }}
          </span>
          <span v-else-if="wikiStatus.publicPassives.cached">
            {{ msg('Saved copy|Сохранённая копия|缓存副本|저장된 사본') }}
          </span>
        </p>
        <p v-if="wikiStatus.publicPassiveNodes?.rulesVersion === 2" class="wiki-data-meta">
          <strong>{{ msg('Passive descriptions|Описания пассивок|天赋描述|패시브 설명') }}</strong>
          <span
            >{{ msg('Patch|Патч|版本|패치') }} {{ wikiStatus.publicPassiveNodes.build }} ·
            {{ msg('Hotfix|Хотфикс|热修复|핫픽스') }}
            {{ wikiStatus.publicPassiveNodes.hotfix }}</span
          >
          <span>{{
            msg(
              'Official text. Grouped stat tables not verified against rules v2.|Официальный текст. Сводные таблицы не проверены по правилам v2.|官方文本；属性表未按规则 v2 验证。|공식 설명; 능력치 표는 규칙 v2 검증을 거치지 않았습니다.',
            )
          }}</span>
          <span
            >{{ msg('Grouped stat build|Билд сводных характеристик|属性表版本|능력치 표 빌드') }}
            {{ wikiStatus.groupedPassiveSourcesBuild }}</span
          >
          <span v-if="wikiStatus.publicPassiveNodes.cached">{{
            msg('Saved copy|Сохранённая копия|缓存副本|저장된 사본')
          }}</span>
        </p>
        <span
          v-if="!wikiStatus.verified"
          class="wiki-formula-warning"
          :title="
            msg(
              'Estimates may use older game rules.|Оценки могут использовать прежние правила игры.|估算值可能使用旧版规则。|추정값에 이전 게임 규칙이 사용될 수 있습니다.',
            )
          "
        >
          {{
            msg(
              'Drop formulas unverified|Формулы дропа не проверены|掉落公式未验证|드롭 공식 미검증',
            )
          }}
        </span>
      </div>
      <label class="library-search"
        ><span aria-hidden="true">⌕</span
        ><input
          ref="searchInput"
          v-model="query"
          type="search"
          :aria-label="search"
          :placeholder="search"
          @input="article = null"
      /></label>
      <nav :aria-label="msg('Breadcrumb|Путь|路径|경로')" class="crumbs">
        <button v-if="article || category" @click="browse()">{{ msg(all) }}</button>
        <span v-else aria-current="page">{{ msg(all) }}</span><template v-if="article || category"
          ><span>›</span
          ><button v-if="article || group" @click="browse(article?.category || category)">
            {{ msg(categories[article?.category || category]) }}</button
          ><span v-else aria-current="page">{{ msg(categories[category]) }}</span></template
        ><template v-if="article || group"
          ><span>›</span
          ><button
            v-if="article || baseFamily"
            @click="browse(article?.category || category, article?.group || group)"
          >
            {{ msg(groups[article?.group || group]) }}</button
          ><span v-else aria-current="page">{{ msg(groups[group]) }}</span></template
        >
        <template
          v-if="
            baseFamily &&
            (!article || (article.group === group && baseFamilyOf(article) === baseFamily))
          "
        >
          <span>›</span>
          <button v-if="weaponGrip || article" @click="selectBase(baseFamily)">
            {{ msg(baseFamily) }}
          </button>
          <span v-else aria-current="page">{{ msg(baseFamily) }}</span>
          <template v-if="weaponGrip && (!article || gripOf(article) === weaponGrip)">
            <span>›</span>
            <button v-if="article" @click="selectBase(baseFamily, weaponGrip)">
              {{ msg(weaponGrip) }}
            </button>
            <span v-else aria-current="page">{{ msg(weaponGrip) }}</span>
          </template>
        </template>
        <template v-if="article"
          ><span>›</span><span aria-current="page">{{ msg(article.title) }}</span></template
        >
      </nav>
      <template v-if="article"
        ><div class="article-actions">
          <button class="back" @click="stepBack()">
            {{
              trail.length
                ? msg(trail.at(-1).entry.title)
                : msg('Results list|Список результатов|结果列表|결과 목록')
            }}</button><button v-if="mode !== 'database'" class="back" @click="openRecord(article)">
            {{ msg('Database entry|Карточка в базе|资料|데이터베이스 항목') }} ›
          </button>
          <button
            v-if="articlePrice"
            class="back wiki-price"
            @click="emit('open-unique', articlePrice, article)"
          >
            <WikiPrice :source="priceSource" :row="articlePrice" :exchange="exchange" /> ↗
          </button>
        </div>
        <div
          v-if="
            mode === 'cube' &&
            (article.recipe === 'Restring' ||
              (article.category !== 'cube' &&
                sessionRecipes.some((r) => r.category === 'cube' && r.recipe === article.recipe)))
          "
          class="tool-tabs"
          role="group"
          :aria-label="msg('Simulator|Симулятор')"
        >
          <button :aria-pressed="idolMode === 'idol'" @click="idolMode = 'idol'">
            {{
              article.recipe === 'Restring'
                ? msg('Roll an idol|Подбор идола')
                : msg('Try recipe|Попробовать рецепт')
            }}
          </button>
          <button :aria-pressed="idolMode === 'session'" @click="idolMode = 'session'">
            {{ msg('Crafting session|Цепочка крафта') }}
          </button>
        </div>
        <CraftSession
          v-if="mode === 'forge'"
          :guide="article"
          :recipes="sessionRecipes.filter((r) => r.category === 'forge')"
        />
        <template v-else-if="mode === 'cube'"
          ><SigilSession
            v-if="['SigilBind', 'OathBind'].includes(article.op)"
            :guide="article" /><MaterialSession
            v-if="materialRecipes.some((r) => r.recipe === article.recipe)"
            :guide="materialRecipes.find((r) => r.recipe === article.recipe)"
            :recipes="materialRecipes" /><CraftSession
            v-if="sessionRecipes.some((r) => r.category === 'cube' && r.recipe === article.recipe)"
            v-show="
              (article.recipe !== 'Restring' && article.category === 'cube') ||
              idolMode === 'session'
            "
            :guide="
              sessionRecipes.find((r) => r.category === 'cube' && r.recipe === article.recipe)
            "
            :recipes="sessionRecipes.filter((r) => r.category === 'cube')" /><IdolSimulator
            v-if="article.recipe === 'Restring'"
            v-show="idolMode === 'idol'" /><PracticeCube
            v-if="article.category !== 'cube' && article.recipe !== 'Restring'"
            v-show="
              idolMode !== 'session' ||
              !sessionRecipes.some((r) => r.category === 'cube' && r.recipe === article.recipe)
            "
            :key="article.recipe"
            :guide="article"
        /></template>
        <template v-else>
          <button
            v-if="labEntry"
            class="back"
            @click="switchMode(article.category === 'forge' ? 'forge' : 'cube', labEntry)"
          >
            {{ msg(modes[article.category === 'forge' ? 'forge' : 'cube']) }} ›
          </button>
          <GameEntry
            v-if="article.reference"
            :entry="article"
            @tag="showTag"
            @read="follow"
            @builds="$emit('builds', { ...$event, from: article })"
          >
            <template #patch-history>
              <WikiCardPatchHistory
                v-if="cardHistory.length"
                :entry="article"
                :history="cardHistory"
                @read="follow"
              />
            </template>
          </GameEntry>
          <article
            v-else-if="article.headings || article.photos || (article.rows && article.headers)"
            class="record loot-record"
          >
            <header class="record-title">
              <img :src="article.imageSrc" alt="" />
              <h1>
                <CraftKeywords
                  v-if="article.encounterGuide"
                  :text="msg(article.title)"
                  :current="article"
                  @read="follow"
                /><template v-else>{{ msg(article.title) }}</template>
              </h1>
            </header>
            <p v-if="article.passiveVersion" class="rune-value-note">
              <template v-if="article.passiveRegion">{{ article.passiveRegion }} · </template>
              {{
                msg(
                  'Broken Oath public API|Публичный API Broken Oath|Broken Oath 公开 API|Broken Oath 공개 API',
                )
              }}
              · {{ msg('Patch|Патч|版本|패치') }} {{ article.passiveVersion.build }} ·
              {{ msg('hotfix|хотфикс|热修|핫픽스') }} {{ article.passiveVersion.hotfix }}
            </p>
            <WikiCardPatchHistory
              v-if="article.passiveNodeId && cardHistory.length"
              :entry="article"
              :history="cardHistory"
            />
            <WikiPassiveMap
              v-if="article.passiveNodeId"
              :node-id="article.passiveNodeId"
              :name="msg(article.title)"
              :version="article.passiveVersion"
              :layout="article.passiveLayout"
            />
            <WikiItemDropRoutes
              v-if="article.uniqueId && article.dropRoutes?.length"
              :entry="article"
              @read="follow"
            />
            <dl v-if="article.uniqueId" class="wiki-item-facts">
              <div
                v-for="(line, index) in article.paragraphs"
                v-show="
                  !article.dropRoutes?.length ||
                  (index !== 2 &&
                    !/^(?:Verified drop rolls|Drop chance)/.test(article.headings[index]))
                "
                :key="article.headings[index]"
              >
                <dt>{{ msg(article.headings[index]) }}</dt>
                <dd v-if="index === 2 && article.sourceLines?.length">
                  <div v-for="source in article.sourceLines" :key="source">
                    <CraftKeywords :text="msg(source)" :current="article" @read="follow" />
                  </div>
                </dd>
                <dd v-else>
                  <CraftKeywords :text="msg(line)" :current="article" @read="follow" />
                </dd>
              </div>
            </dl>
            <div v-else-if="article.paragraphs.length" class="reading-notes">
              <section v-for="(line, index) in article.paragraphs" :key="line">
                <h3>
                  <img :src="noteIcons[index % noteIcons.length]" alt="" />{{
                    msg(article.headings[index])
                  }}
                </h3>
                <PinnacleLocation
                  v-if="index === 0 && article.pinnacle"
                  :pinnacle="article.pinnacle"
                  :entry="article"
                  @read="follow"
                />
                <RaidLocations
                  v-else-if="index === 0 && article.raidMaps"
                  :maps="article.raidMaps"
                  :zones="article.paragraphs[0].split(', ')"
                  :entry="article"
                  @read="follow"
                />
                <p v-else><CraftKeywords :text="msg(line)" :current="article" @read="follow" /></p>
              </section>
            </div>
            <button
              v-if="article.uniqueId"
              type="button"
              class="back"
              @click="
                emit(
                  'open-unique',
                  [variantsById.get(article.uniqueId).base, article.uniqueId],
                  article,
                )
              "
            >
              {{ msg('View on Market|Открыть на рынке') }}
            </button>
            <UniqueFacts v-if="article.uniqueId" :uid="article.uniqueId" artwork />
            <CoreRewards
              v-if="
                [
                  'core',
                  'drop-source-the core',
                  'drop-source-core guardian',
                  'drop-source-core lord',
                ].includes(article.id)
              "
            />
            <GuardianRoll v-if="article.signatureItems" :items="article.signatureItems" />
            <div v-if="article.photos" class="event-gallery">
              <figure v-for="photo in article.photos" :key="photo.src">
                <img :src="photo.src" :alt="msg(photo.caption)" loading="lazy" />
                <figcaption>{{ msg(photo.caption) }}</figcaption>
              </figure>
            </div>
            <template v-if="article.id === 'stat-CurseEffect'">
              <section v-for="[heading, gems] in curseGemGroups" :key="heading">
                <h3>{{ msg(heading) }}</h3>
                <nav class="event-links" :aria-label="msg(heading)">
                  <button
                    v-for="gem in gems"
                    :key="gem.id"
                    class="back curse-gem"
                    :data-gem-id="gem.id"
                    @click="follow(gem)"
                  >
                    <EntryArt :entry="gem" />{{ msg(gem.title) }}
                  </button>
                </nav>
              </section>
            </template>
            <nav v-if="activityLinks.length" class="event-links">
              <button
                v-for="entry in activityLinks"
                :key="entry.id"
                class="back"
                :data-article-link="entry.id"
                @click="follow(entry)"
              >
                {{ msg(entry.title) }} ›
              </button>
            </nav>
            <button
              v-if="relatedArticle"
              class="back"
              :data-article-link="relatedArticle.id"
              @click="follow(relatedArticle)"
            >
              {{ msg(relatedArticle.title) }} ›
            </button>
            <StatSourceTable
              v-if="article.penaltyRows"
              :key="article.id + '-penalty'"
              title="Rupture Level penalty|Штраф по уровню разлома"
              :headers="['RL', 'Penalty (points)|Штраф (пункты)', 'Needed for 75%|Нужно для 75%']"
              :rows="article.penaltyRows"
              :numeric="[1, 2]"
            />
            <p v-if="article.uniqueRewardNote">{{ msg(article.uniqueRewardNote) }}</p>
            <template v-if="article.damageTables">
              <StatSourceTable
                v-for="table in article.damageTables"
                :ref="
                  (el) =>
                    el ? damageTables.set(table.group, el) : damageTables.delete(table.group)
                "
                :key="article.id + table.group"
                :title="table.title"
                :headers="table.headers"
                :rows="table.rows"
                :numeric="table.numeric ?? (table.group === 'passives' ? [3] : [])"
              >
                <template #item="{ row }">
                  <button
                    v-if="
                      (table.targetGroups?.get(row) || table.group) !== 'passives' &&
                      damageTarget(table, row)
                    "
                    class="unique-drop"
                    @mouseenter="showStatItem($event, row, damageTarget(table, row))"
                    @focus="showStatItem($event, row, damageTarget(table, row))"
                    @mouseleave="rewardTip.close()"
                    @blur="rewardTip.close()"
                    @keydown.esc="rewardTip.close()"
                    @click="
                      rewardTip.close();
                      follow(damageTarget(table, row));
                    "
                  >
                    <EntryArt :entry="damageTarget(table, row)" />{{ msg(row[0]) }}
                  </button>
                  <PassiveSourceLink
                    v-else-if="(table.targetGroups?.get(row) || table.group) === 'passives'"
                    :name="row[0]"
                    :targets="passiveLinks(table.targets, row)"
                    @open="follow"
                  />
                  <span v-else>{{ msg(row[0]) }}</span>
                </template>
              </StatSourceTable>
            </template>
            <template v-if="article.id === 'catacomb-destinations'">
              <h2>{{ msg('Boss rewards|Награды босса|首领奖励|보스 보상') }}</h2>
              <dl class="reward-grid">
                <div v-for="[node, reward] in article.rows" :key="node">
                  <dt><img alt="" :src="'./' + rewardArt[node]" />{{ node }}</dt>
                  <dd>{{ msg(reward) }}</dd>
                </div>
              </dl>
            </template>
            <template v-if="article.statTargets">
              <p v-if="article.hasRuneBonuses" class="rune-value-note">
                {{
                  msg(
                    'Rune values are halved in magic, rare and unique items.|Бонус рун в магических, редких и уникальных предметах делится пополам.|魔法、稀有和暗金物品中的符文效果减半。|마법, 희귀, 고유 아이템에서는 룬 효과가 절반입니다.',
                  )
                }}
              </p>
              <StatSourceTable
                ref="itemTable"
                :key="article.id + '-items'"
                title="Items|Предметы|物品|아이템"
                :headers="article.headers"
                :rows="article.rows"
                :numeric="article.headers.slice(1).map((_, i) => i + 1)"
                :initial="article.rows.some((r) => r[1] !== '—') ? 1 : 2"
              >
                <template #item="{ row }"
                  ><button
                    v-if="statPage(row[0])"
                    class="unique-drop"
                    @mouseenter="showStatItem($event, row, statPage(row[0]))"
                    @focus="showStatItem($event, row, statPage(row[0]))"
                    @mouseleave="rewardTip.close()"
                    @blur="rewardTip.close()"
                    @click="
                      rewardTip.close();
                      follow(statPage(row[0]));
                    "
                  >
                    <EntryArt :entry="statPage(row[0])" /><span>{{ row[0] }}</span></button
                  ><span v-else>{{ row[0] }}</span></template
                >
              </StatSourceTable>
              <StatSourceTable
                ref="passiveTable"
                :key="article.id + '-tree'"
                title="Passive tree|Пассивки дерева|天赋树|패시브 트리"
                :headers="[
                  'Passive|Пассивка|天赋|패시브',
                  'Region|Ветка|区域|지역',
                  'Modifier type|Тип бонуса|词缀类型|속성 유형',
                  'Per node|За один узел|每个节点|노드당',
                  'Nodes|Узлов|节点数|노드 수',
                ]"
                :rows="article.passiveRows"
                :numeric="[3, 4]"
                :initial="3"
              >
                <template #item="{ row }">
                  <PassiveSourceLink
                    :name="row[0]"
                    :targets="passiveLinks(article.passiveTargets, row)"
                    @open="follow"
                  />
                </template>
              </StatSourceTable>
            </template>
            <div
              v-else-if="article.rows?.length && article.id !== 'catacomb-destinations'"
              class="loot-scroll"
              :class="{ 'socket-stats': article.category === 'materials' }"
            >
              <p v-if="article.hasRuneBonuses" class="rune-value-note">
                {{
                  msg(
                    'Rune rows show full values. Magic, rare and unique items receive half the listed rune bonus.|В таблице указана полная сила рун. В магическом, редком или уникальном предмете руна даёт половину указанного бонуса.|表中列出符文的完整数值。魔法、稀有和暗金物品获得一半符文加成。|표에는 룬의 전체 수치가 표시됩니다. 마법, 희귀, 고유 아이템에서는 룬 효과가 절반입니다.',
                  )
                }}
              </p>
              <div v-if="article.rows.length > 1 && !article.uniqueId" class="wiki-fields">
                <label
                  >{{ msg('Search table|Поиск по таблице|搜索表格|표 검색')
                  }}<input ref="tableSearchInput" v-model="tableQuery" type="search"
                /></label>
                <label v-if="tableBosses.length"
                  >{{ msg('Boss or encounter|Босс или встреча|首领或遭遇战|보스 또는 전투') }}
                  <select v-model="tableBoss">
                    <option value="">
                      {{ msg('All sources|Все источники|所有来源|모든 출처') }}
                    </option>
                    <option v-for="name in tableBosses" :key="name">{{ name }}</option>
                  </select>
                </label>
              </div>
              <WikiTable
                :key="article.id"
                :rows="tableRows"
                :headers="article.headers.map(msg)"
                :cell="(row, i) => msg(String(row[i] ?? ''))"
              >
                <template #default="{ rows: sortedRows }">
                  <tr v-for="row in sortedRows" :key="JSON.stringify(row)">
                    <td v-for="(v, i) in row" :key="i">
                      <div :class="{ 'sigil-name': i === 0 && article.id === 'rupture-sigils' }">
                        <img
                          v-if="i === 0 && article.id === 'rupture-sigils' && sigilArt(row[0])"
                          class="reward-art"
                          alt=""
                          :src="sigilArt(row[0])"
                        />
                        <details
                          v-if="i === 0 && article.variants?.[JSON.stringify(row)]?.length > 1"
                        >
                          <summary class="unique-drop">
                            <img alt="" :src="itemIcon(...(rewardItem(v) || []))" />{{ v }} ·
                            {{ article.variants[JSON.stringify(row)].length }}
                          </summary>
                          <button
                            v-for="id in article.variants[JSON.stringify(row)]"
                            :key="id"
                            class="unique-drop"
                            @mouseenter="showReward($event, v, id)"
                            @focus="showReward($event, v, id)"
                            @blur="rewardTip.close()"
                            @mouseleave="rewardTip.close()"
                            @click="openReward(v, id)"
                          >
                            {{ uniquePages.get(id)?.title || variantsById.get(id)?.name || v }}
                          </button>
                        </details>
                        <button
                          v-else-if="
                            i === 0 &&
                            !article.uniqueId &&
                            rewardItem(v, article.variants?.[JSON.stringify(row)]?.[0])
                          "
                          type="button"
                          class="unique-drop"
                          @mouseenter="
                            showReward($event, v, article.variants?.[JSON.stringify(row)]?.[0])
                          "
                          @focus="
                            showReward($event, v, article.variants?.[JSON.stringify(row)]?.[0])
                          "
                          @mouseleave="rewardTip.close()"
                          @blur="rewardTip.close()"
                          @click="openReward(v, article.variants?.[JSON.stringify(row)]?.[0])"
                        >
                          <img
                            alt=""
                            :src="
                              itemIcon(
                                ...rewardItem(v, article.variants?.[JSON.stringify(row)]?.[0]),
                              )
                            "
                          /><span>{{
                            uniquePages.get(article.variants?.[JSON.stringify(row)]?.[0])?.title ||
                            v
                          }}</span
                          ><small
                            v-if="priceFor(v, article.variants?.[JSON.stringify(row)]?.[0])"
                            class="wiki-price"
                            ><WikiPrice
                              :source="priceSource"
                              :row="priceFor(v, article.variants?.[JSON.stringify(row)]?.[0])"
                              :exchange="exchange"
                          /></small>
                        </button>
                        <span v-else-if="article.uniqueId && i === 0">{{ v }}</span>
                        <WikiDropSourceList
                          v-else-if="article.dropOverview?.get(row)?.[i]?.length"
                          :entries="article.dropOverview.get(row)[i]"
                          :current="article"
                          @read="follow"
                        />
                        <CraftKeywords v-else :text="msg(v)" :current="article" @read="follow" />
                      </div>
                    </td>
                  </tr>
                </template>
                <template #empty>
                  <div class="empty-result">
                    {{ msg('No matches|Ничего не найдено|无匹配结果|검색 결과 없음') }}
                    <button
                      v-if="tableQuery || tableBoss"
                      @click="
                        tableQuery = '';
                        tableBoss = '';
                        tableSearchInput?.focus();
                      "
                    >
                      {{ t('Сбросить фильтры') }}
                    </button>
                  </div>
                </template>
              </WikiTable>
            </div>
            <RivenPool v-if="article.id === 'forge-t0-riven'" />
          </article>
          <article
            v-else-if="article.category === 'patchNotes'"
            class="record patch-note"
            aria-labelledby="patch-note-title"
          >
            <header class="record-title">
              <EntryArt :entry="article" />
              <h1 id="patch-note-title">{{ msg(article.title) }}</h1>
            </header>
            <PatchNote :entry="article" :catalog="wikiDatabase" @read="follow" />
            <PatchArchiveComparison
              v-if="articleArchive"
              :snapshot="articleArchive"
              :catalog="wikiDatabase"
              @read="follow"
            />
          </article>
          <article v-else-if="article.category === 'codex'" class="record loot-record">
            <header class="record-title">
              <EntryArt :entry="article" />
              <h1>{{ msg(article.title) }}</h1>
            </header>
            <section v-if="article.effectStats">
              <h3>{{ msg('Uniques|Уники|暗金|고유 아이템') }}</h3>
              <button
                v-for="item in cubeItems.uniques.filter((u) =>
                  u.lines.some((l) => article.effectStats.includes(l.key?.[0]) && l.hi > 0),
                )"
                :key="item.id"
                class="unique-drop"
                @mouseenter="showReward($event, item.name, item.id)"
                @focus="showReward($event, item.name, item.id)"
                @mouseleave="rewardTip.close()"
                @blur="rewardTip.close()"
                @click="openReward(item.name, item.id)"
              >
                <img :src="itemIcon(item.base, item.id)" alt="" />{{ item.name
                }}{{ item.id.endsWith('_primal') ? ' · Primal' : '' }}
              </button>
              <h3>{{ msg('Passive tree|Дерево пассивок|天赋树|패시브 트리') }}</h3>
              <ul>
                <li v-for="node in article.passiveSources" :key="node">{{ node }}</li>
              </ul>
            </section>
            <section
              v-for="[heading, body] in [
                ...(article.notes || []),
                ...(article.playerExamples || []),
              ]"
              :key="heading"
            >
              <h3>{{ msg(heading) }}</h3>
              <p><CraftKeywords :text="msg(body)" :current="article" @read="follow" /></p>
            </section>

            <div v-if="activityLinks.length" class="codex-links">
              <button v-for="entry in activityLinks" :key="entry.id" @click="follow(entry)">
                <img
                  v-if="entry.photos?.length"
                  :src="entry.photos[0].src"
                  :alt="msg(entry.photos[0].caption)"
                  class="codex-photo"
                /><EntryArt v-else :entry="entry" /> <span>{{ msg(entry.title) }}</span><b>›</b>
              </button>
            </div>
          </article>
          <ForgeReference v-else-if="article.imageSrc" :guide="article" @read="follow" />
          <article v-else class="record">
            <header class="record-title">
              <img :src="'./market-art/' + article.icon + '.webp'" alt="" />
              <div>
                <small>{{ article.family }}</small>
                <h1>{{ msg(article.title) }}</h1>
              </div>
            </header>
            <div class="recipe-facts">
              <section
                v-for="[key, label] in [
                  ['ingredients', 'Ingredients|Ингредиенты|材料|재료'],
                  ['outcome', 'Result|Результат|结果|결과'],
                  ['keeps', 'Keeps|Сохраняется|保留|유지'],
                  ['uses', 'Consumes|Расходуется|消耗|소모'],
                ].filter(([key]) => article[key])"
                :key="key"
                :class="key"
              >
                <h3>{{ msg(label) }}</h3>
                <ul
                  v-if="
                    key === 'ingredients' && msg(article[key] || article.lab?.[key]).includes(' + ')
                  "
                >
                  <li
                    v-for="(part, index) in msg(article[key] || article.lab?.[key]).split(' + ')"
                    :key="index"
                  >
                    <CraftKeywords :text="part" :current="article" @read="follow" />
                  </li>
                </ul>
                <p v-else>
                  <CraftKeywords
                    :text="msg(article[key] || article.lab?.[key])"
                    :current="article"
                    @read="follow"
                  />
                </p>
              </section>
            </div>
            <details v-if="article.lab">
              <summary>{{ msg('Step by step|Пошаговая инструкция|步骤|단계별 안내') }}</summary>
              <GuideArticle :guide="article.lab" reference-only />
            </details>
          </article>
          <nav v-if="article.category !== 'currency'" class="crumbs">
            <button v-for="c in currenciesFor(article)" :key="c.id" @click="openRecord(c)">
              {{ c.title }} ›
            </button>
          </nav>
          <nav v-else class="crumbs">
            <button
              v-for="r in cubeRecords.filter((r) =>
                currenciesFor(r).some((c) => c.id === article.id),
              )"
              :key="r.id"
              @click="openRecord(r)"
            >
              {{ r.recipe }} ›
            </button>
          </nav>
        </template></template
      >
      <WikiHome
        v-else-if="mode === 'database' && !category && !query.trim()"
        :art="navArt"
        @browse="browse"
        @article="read"
        @simulate="switchMode"
      />
      <template v-else
        ><h1>
          {{ baseScope || msg(groups[group] || categories[category] || all)
          }}<template v-if="selectedTag">
            · {{ selectedTag.replace(/([a-z])([A-Z])/g, '$1 $2') }}</template
          >
          <small class="result-count">{{ results.length }}</small>
        </h1>
        <button v-if="selectedTag" class="back" @click="stepBack()">
          {{
            msg(
              tagHistory.length
                ? 'Related article|Связанная статья|相关条目|관련 문서'
                : 'Wiki home|Главная вики|百科首页|위키 홈',
            )
          }}
        </button>
        <aside v-if="showPatchHistory && unseenPatchData" class="patch-data-status" role="status">
          <strong>
            {{ msg('Game data|Данные игры|游戏数据|게임 데이터') }}:
            {{ msg('Patch|Патч|补丁|패치') }} {{ unseenPatchData.label
            }}<template v-if="unseenPatchData.hotfix">
              · {{ msg('Hotfix|Хотфикс|热修复|핫픽스') }} {{ unseenPatchData.hotfix }}</template
            >
            <small v-if="unseenPatchData.cached">
              ({{ msg('saved copy|сохранённая копия|已保存的副本|저장된 사본') }})
            </small>
          </strong>
          <p v-if="unseenPatchData.patch != null">
            {{
              msg(
                'The Broken Oath public API has published data for this version. Verified notes for it are not yet available in the Wiki.|Публичный API Broken Oath опубликовал данные этой версии. Проверенного патчноута для неё пока нет в Вики.|Broken Oath 公共 API 已发布此版本的数据。维基暂未收录该版本的已核实补丁说明。|Broken Oath 공개 API에 이 버전의 데이터가 게시되었습니다. 위키에는 검증된 패치 노트가 아직 없습니다.',
              )
            }}
          </p>
        </aside>
        <PatchArchiveComparison
          v-if="
            showPatchHistory &&
            archiveComparison &&
            !patchArticles.some((note) => archiveAppliesToArticle(archiveComparison, note))
          "
          :snapshot="archiveComparison"
          :catalog="wikiDatabase"
          :notes-pending="!unseenPatchData"
          @read="follow"
        />
        <PatchHistory
          v-if="showPatchHistory && results.length"
          :entries="results.slice(0, limit)"
          :latest-id="latestPatchNoteId"
          @read="read"
        />
        <div
          v-else-if="results.length"
          class="cards"
          :class="{ materials: results.some((g) => g.category === 'materials') }"
        >
          <button
            v-for="g in results.slice(0, limit)"
            :key="g.category + g.group + entryId(g)"
            class="guide-card"
            :class="{ 'unique-result': g.uniqueId }"
            @click="read(g)"
          >
            <EntryArt :entry="g" /><span
              ><small v-if="g.uniqueId"
                >{{ msg('Base|База|基底|베이스') }} · {{ g.paragraphs[0] }}</small
              ><small v-else
                >{{ msg(categories[g.category]) }} · {{ msg(groups[g.group])
                }}<template v-if="g.passiveRegion"> · {{ g.passiveRegion }}</template></small
              ><strong>{{ msg(g.title) }}</strong
              ><small v-if="priceFor(g)" class="wiki-price"
                ><WikiPrice :source="priceSource" :row="priceFor(g)" :exchange="exchange" /></small
              ><BasePreview v-if="g.category === 'bases'" :entry="g" /><template v-else
                ><span v-for="line in previewLines(g)" :key="line" class="card-effect">{{
                  line
                }}</span
                ><span v-if="g.uniqueId && g.paragraphs[2]" class="unique-source"
                  >{{ t('Источник') }} · {{ msg(g.paragraphs[2]) }}</span
                ></template
              ></span
            ><b aria-hidden="true">›</b>
          </button>
        </div>
        <button v-if="results.length > limit" class="back" @click="limit += 48">
          {{ msg('Show more|Показать ещё') }} · {{ results.length - limit }}
        </button>
        <div v-if="!results.length" class="empty-result">
          <span role="status">{{ t('Нет совпадений') }}</span>
          <button
            v-if="mode === 'database' && query.trim() && (category || selectedTag)"
            @click="
              browse();
              searchInput.focus();
            "
          >
            {{ msg('Search all wiki sections|Искать по всей вики|搜索整个百科|전체 위키 검색') }}
          </button>
          <button
            @click="
              if (query) query = '';
              else browse();
              searchInput.focus();
            "
          >
            {{
              query
                ? msg('Clear search|Очистить поиск|清除搜索|검색 지우기')
                : t('Сбросить фильтры')
            }}
          </button>
        </div></template
      >
    </section>
    <LadderTooltip ref="rewardTip" />
  </div>
</template>
<style scoped>
.rune-value-note {
  margin: 0 0 12px;
  color: #b4c6cf;
}
.socket-stats table {
  table-layout: fixed;
  width: 100%;
}
.socket-stats th:first-child {
  width: clamp(7rem, 25%, 13rem);
}
.socket-stats td {
  overflow-wrap: anywhere;
}
.card-effect {
  line-height: 1.45;
}
.guide-card > span {
  min-width: 0;
}

.wiki-data-status,
.wiki-data-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  min-width: 0;
  font-size: 12px;
}
.wiki-data-status {
  margin-bottom: 8px;
}
.wiki-data-meta {
  margin: 0;
  color: #b0c7d5;
}
.wiki-data-meta > span + span::before {
  margin-inline-end: 8px;
  color: #7792a2;
  content: '·';
}
.wiki-formula-warning {
  padding: 2px 6px;
  border: 1px solid #554633;
  border-radius: 4px;
  background: #30291f;
  color: #e8c996;
}
.patch-data-status {
  max-width: 860px;
  margin: 0 0 16px;
  padding: 10px 12px;
  background: var(--wiki-surface);
  border: 1px solid var(--wiki-border);
  border-left: 3px solid #a6ddc9;
  border-radius: 6px;
}
.patch-data-status strong {
  color: #a6ddc9;
}
.patch-data-status p {
  margin: 4px 0 0;
}
.result-count {
  margin-inline-start: 0.55em;
  font-variant-numeric: tabular-nums;
}
.sigil-name {
  display: flex;
  align-items: center;
  gap: 8px;
}
.reward-art {
  flex: none;
  width: 23px;
  height: 23px;
  object-fit: contain;
  vertical-align: middle;
}
.sim-tools {
  padding: 9px 0;
  border-bottom: 1px solid #354955;
}
.sim-tools > small {
  color: #a7bac7;
}
.sim-tools > div {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(80px, 100%), 1fr));
  gap: 3px;
}
.wiki-shelf h3 {
  margin: 16px 8px 4px;
  color: #a6c2ce;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.025em;
}
.loot-scroll {
  overflow-x: auto;
}
.loot-record table {
  width: 100%;
  border-collapse: collapse;
}
.loot-record th,
.loot-record td {
  text-align: left;
  padding: 8px;
  border-bottom: 1px solid #354450;
}

.guide-library {
  grid-column: 1/-1;
  min-height: 0;
  display: grid;
  grid-template-columns: clamp(200px, 19vw, 230px) minmax(0, 1fr);
  background: #18232c;
}
.guide-nav,
.guide-content {
  overflow: auto;
}
.guide-nav {
  padding: 20px 10px;
  background: #141e27;
  border-right: 1px solid #34424e;
}
.guide-nav h2 {
  font-size: 14px;
  margin: 0 8px 16px;
  color: #afc4d2;
}
.guide-nav button {
  width: 100%;
  min-width: 0;
  white-space: normal;
  overflow-wrap: anywhere;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  text-align: left;
  border-radius: 5px;
}
.guide-nav [aria-pressed='true'],
.guide-nav button:hover,
.guide-card:hover {
  background: #294049;
  color: #b2ead2;
}
.subnav {
  border-left: 1px solid #465765;
  margin: 4px 0 8px 12px;
  padding-left: 5px;
}
.subnav button,
.crumbs,
.back {
  font-size: 12px;
}
.guide-content {
  padding: clamp(14px, 2.5vw, 30px);
  min-width: 0;
}
.library-search {
  display: flex;
  align-items: center;
  gap: 8px;
  background: #101a22;
  border: 1px solid #485c68;
  border-radius: 6px;
  padding: 7px 10px;
  max-width: 640px;
}
.library-search:focus-within {
  outline: 2px solid #80bfb3;
}
.library-search input {
  background: transparent;
  color: inherit;
  outline: 0;
  width: 100%;
}
.crumbs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin: 18px 0;
  color: #a5bbc8;
}
.crumbs button,
.back,
.empty-result button {
  color: #a9dece;
}
.guide-content h1 {
  font-size: 23px;
  margin: 10px 0 16px;
}
.guide-content h1 small {
  color: #9bb2bd;
  font-size: 14px;
}
.cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
  gap: 9px;
}
.cards.materials {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
}
.cards.materials .card-effect {
  text-wrap: pretty;
}
.guide-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px;
  text-align: left;
  background: #202e39;
  border: 1px solid #394b57;
  border-radius: 6px;
}
.guide-card.unique-result {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-content: start;
  align-items: start;
  gap: 2px 8px;
}
.unique-result > span {
  display: contents;
}
.unique-result > .entry-art {
  grid-area: 1 / 1 / 3 / 2;
}
.unique-result > b {
  grid-area: 1 / 3;
}
.unique-result > span > small,
.unique-result > span > strong {
  grid-column: 2;
}
.unique-result > span > .unique-source,
.unique-result > span > .card-effect {
  grid-column: 1 / -1;
  overflow-wrap: anywhere;
}
.unique-result .unique-source {
  margin-top: 6px;
  padding-top: 5px;
  border-top: 1px solid #394b57;
}
.unique-result .card-effect + .card-effect {
  margin-top: 4px;
}
.guide-card img {
  width: 36px;
  height: 36px;
  object-fit: contain;
}
.guide-card span span,
.guide-card small {
  display: block;
  color: #a5bac5;
  font-size: 12px;
}
.guide-card strong {
  display: block;
  margin: 3px 0;
}
.guide-card b {
  margin-left: auto;
}
.guide-library button:focus-visible {
  outline: 2px solid #87cabc;
}

.article-actions,
.tool-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 12px 0;
}
.back,
.tool-tabs button {
  display: inline-flex;
  align-items: center;
  padding: 6px 12px;
  border: 1px solid #405461;
  border-radius: 6px;
  background: #1e303b;
}
.tool-tabs [aria-pressed='true'] {
  background: #29483f;
  color: #b9eedc;
  border-color: #76b9a2;
}
.guide-content :deep(article),
.record {
  line-height: 1.55;
}
.guide-content :deep(article p) {
  max-width: 76ch;
  margin: 8px 0 16px;
}
.record,
.guide-content :deep(.reference) {
  padding: clamp(14px, 2vw, 24px);
  background: #192732;
  border: 1px solid #364a57;
  border-radius: 8px;
  min-width: 0;
  width: 100%;
  box-sizing: border-box;
}
.record-title {
  display: flex;
  gap: 12px;
  align-items: center;
  margin-bottom: 16px;
}
.record-title img {
  width: 40px;
  height: 40px;
  object-fit: contain;
}
.record-title h1 {
  margin: 0;
}
.event-gallery {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
  gap: 12px;
}
.event-gallery figure {
  margin: 0;
}
.event-gallery img {
  width: 100%;
  height: auto;
  display: block;
  border-radius: 6px;
}
.event-gallery figcaption {
  padding: 6px 0;
  color: #b9c9d3;
}
.curse-gem {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.curse-gem .entry-art {
  width: 20px;
  height: 20px;
}
.event-links {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 12px 0;
}
.reading-notes {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
  gap: 12px;
  margin: 0 0 20px;
}
.reading-notes section {
  padding: 12px 16px;
  background: #20313b;
  border-left: 2px solid #78bca7;
}
.unique-drop {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  text-align: start;
  background: transparent;
  color: #efb16e;
}
.unique-drop span {
  text-decoration: underline;
  text-underline-offset: 0.18em;
}
.unique-drop img {
  width: 28px;
  height: 28px;
  object-fit: contain;
}
.unique-drop:hover,
.unique-drop:focus-visible {
  background: #2a3840;
}

.reading-notes h3 img {
  width: 22px;
  height: 22px;
  object-fit: contain;
}
.reading-notes h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  color: #aedbc9;
  font-size: 15px;
}
.reading-notes section p {
  margin: 5px 0 0;
}
.loot-record th {
  background: #273846;
  color: #bdcbd5;
}
.loot-record tbody tr:nth-child(even) {
  background: #1e2d38;
}
.loot-record td:first-child {
  color: #ebd5a5;
  font-weight: 600;
}
.guide-content :deep(summary) {
  cursor: pointer;
  color: #afdfcf;
  padding: 7px 0;
}
.guide-content :deep(fieldset) {
  min-width: 0;
  border-color: #405360;
  border-radius: 6px;
  padding: 12px;
}
.reward-grid,
.recipe-facts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr));
  gap: 10px;
  margin: 12px 0;
}
.reward-grid > div,
.recipe-facts section {
  border: 1px solid #384d59;
  border-radius: 6px;
  padding: 13px;
  background: #20313c;
}
.reward-grid dt {
  display: flex;
  align-items: center;
  gap: 10px;
  color: #edcf96;
  font-weight: 650;
}
.reward-grid img {
  width: 30px;
  height: 30px;
  object-fit: contain;
}
.reward-grid dd {
  margin: 8px 0 0;
  color: #e5edf1;
  font-variant-numeric: tabular-nums;
}
.recipe-facts {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, max(245px, 42%)), 1fr));
}
.recipe-facts ul {
  padding-inline-start: 1.15em;
  margin: 6px 0 0;
}
.recipe-facts li + li {
  margin-top: 4px;
}
.recipe-facts li::marker {
  color: #86c3b0;
}
.recipe-facts section h3 {
  margin: 0;
  color: #b5ccdb;
  font-size: 14px;
}
.recipe-facts section p {
  margin: 6px 0 0;
}
.recipe-facts .outcome {
  border-top: 2px solid #8bc7ad;
}
.recipe-facts .uses {
  border-top: 2px solid #c09b65;
}
.guide-nav button {
  justify-content: flex-start;
  gap: 8px;
}
.guide-nav button img {
  width: 20px;
  height: 20px;
  object-fit: contain;
  flex: none;
}
.guide-nav .sim-tools button {
  gap: 4px;
  padding-inline: 4px;
}
.guide-nav .nav-counted {
  display: grid;
  grid-template-columns: 20px minmax(0, 1fr) minmax(4ch, max-content);
  gap: 6px;
  padding-inline: 8px;
}
.guide-nav .nav-counted small {
  justify-self: end;
  white-space: nowrap;
  overflow-wrap: normal;
  font-variant-numeric: tabular-nums;
}
.nav-group {
  display: block;
  color: #a6bbc9;
  margin: 6px 10px;
}
.guide-nav {
  padding-bottom: 24px;
}
.base-families {
  margin-inline-start: 0.65rem;
  padding-inline-start: 0.35rem;
  border-inline-start: 1px solid #39515f;
}
.subnav .subgroup-icon {
  width: 18px;
  height: 18px;
}
.empty-result {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding-block: 8px;
}
.wiki-nav-toggle {
  display: none;
}
@media (max-width: 600px) {
  .guide-library {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
  }
  .wiki-nav-toggle {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 14px;
  }
  .guide-library .guide-nav {
    display: none;
  }
  .guide-library.expanded .guide-nav {
    display: block;
  }
  .guide-library.expanded .guide-content {
    display: none;
  }
}
</style>

<style scoped>
.rune-value-note {
  margin: 0 0 12px;
  color: #b4c6cf;
}
.socket-stats table {
  table-layout: fixed;
  width: 100%;
}
.socket-stats th:first-child {
  width: clamp(7rem, 25%, 13rem);
}
.socket-stats td {
  overflow-wrap: anywhere;
}
.card-effect {
  line-height: 1.45;
}
.guide-card > span {
  min-width: 0;
}

.codex-links {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
  gap: 8px;
  margin-top: 16px;
}
.codex-links button {
  background: #20333e;
  border: 1px solid #354c58;
  border-radius: 6px;
  display: flex;
  align-items: center;
  text-align: left;
  gap: 8px;
  padding: 8px;
}
.codex-links b {
  margin-left: auto;
  color: #99cfbd;
}
.codex-photo {
  width: 72px;
  height: 48px;
  object-fit: cover;
}
.codex-links button:hover {
  background: #29443f;
}
</style>
