<script setup>
import ItemArtwork from './ItemArtwork.vue';
defineOptions({ name: 'CharacterLadder' });
import gearCatalogue from './guides/cubeItems.json';
import { formatUniqueMod, hasDisplayableUniqueMod } from './guides/formatUniqueMod.mjs';
import { localTime } from './localTime.mjs';
import PageLoading from './PageLoading.vue';
import {
  useLadderValues,
  compareGearValues,
  datedUniqueQuote,
  itemGearKey,
} from './pricecheck/useLadderValues.mjs';
import { leagueFile, leagueIndex, selectedLeague } from './leagueData';
import { gameEntries } from './guides/gameIndex';
import LadderTooltip from './LadderTooltip.vue';
import { fossilCells, placeIdols } from './ladderIdols.mjs';
import {
  compareRuptureProgress,
  compareTormentProgress,
  formatRuptureProgress,
  tormentLevel,
} from './ladderProgress.mjs';
import { summarizeClasses, summarizeLadder } from './ladderSummary.mjs';
import { classRank, compareClassRanks, publishedCharacterName } from './ladderIdentity.mjs';
import LadderDamageMix from './LadderDamageMix.vue';
import { ladderDamageMix } from './ladderDamageMix.mjs';
import {
  liveBuildPath,
  mergeLatestLadderRow,
  simContextState,
  simDpsScale,
  withSimSource,
} from './ladderSimSource.mjs';
import { treeVersion } from './ladderTreeSource.mjs';
import {
  isArchivedLeague,
  ladderLeagueChoices,
  ladderSnapshotChoice,
  resolveSharedLadder,
  useArchivedLadder,
} from './ladderArchive.mjs';
import {
  closedLadderDates,
  exactArchivedTree,
  findEarlierEquippedLadderBuild,
  formatLadderSnapshotTime,
  readLadderProfileView,
  readExactLadderProfile,
  isExactLadderProfile,
  readLadderObject,
  ladderHistoryUrl,
  ladderSnapshotUrl,
  parseLadderHistory,
  validateLadderSnapshot,
} from './ladderWayback.mjs';
import inventorySizes from './guides/inventorySizes.json';
import SlotPrice from './SlotPrice.vue';
import LadderPicks from './LadderPicks.vue';
import { buildFacets, matchesPicks } from './pickRates.mjs';
import CharacterTree from './CharacterTree.vue';

import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import art from './ladderArt.json';
import { locale, t } from './locale';
import { coinIcon, coinName, itemIcon } from './marketArt';
const props = defineProps({
  catalog: { type: Object, default: undefined },
  worn: { type: String, default: undefined },
  appraisal: { type: Object, default: undefined },
  gearMarket: { type: Object, default: null },
  marketLeagueId: { type: String, default: '' },
  historyData: { type: Object, default: undefined },
  link: { type: Object, default: undefined },
});
const emit = defineEmits(['clear', 'wiki', 'market', 'sharedOpened']);
const leagueState = window.oath.leagueState();
const leagueOptions = ladderLeagueChoices(leagueState.options);
const archive = {
  id: 'bt1-sc-trade',
  name: 'The Bleeding Trial · SC Trade',
  snapshot:
    'https://raw.githubusercontent.com/KhassGit/oath.tools/093db30f0c0ea8923ca8273e3a9325b9c66c4965/ladder.json',
};
const initialLeague = selectedLeague.private
  ? leagueState.marketLeague || leagueOptions.find((league) => !league.latestArchive)
  : selectedLeague;
const ladderLeague = ref(
  leagueOptions.find((league) => league.id === initialLeague?.id) || initialLeague,
);
const snapshotDates = ref([]);
const snapshotRevision = ref('');
const selectedSnapshot = computed(() =>
  ladderSnapshotChoice(ladderLeague.value, snapshotDates.value, snapshotRevision.value),
);
const viewingArchive = computed(() =>
  Boolean(ladderLeague.value?.snapshot || selectedSnapshot.value),
);
let historyRequestVersion = 0;
async function loadSnapshotDates() {
  const league = ladderLeague.value;
  const version = ++historyRequestVersion;
  try {
    const payload = await leagueFile(ladderHistoryUrl(league.id), 300000);
    const entries = closedLadderDates(parseLadderHistory(payload, league.id)).filter(
      (entry) => entry.day !== league.latestArchive?.day,
    );
    if (version === historyRequestVersion) {
      // Keep browsing an already open date even if today's pointer advances.
      const current = snapshotRevision.value ? selectedSnapshot.value : null;
      snapshotDates.value =
        current && !entries.some((entry) => entry.day === current.day)
          ? [current, ...entries].sort((a, b) => b.day.localeCompare(a.day))
          : entries.map((entry) => (current && current.day === entry.day ? current : entry));
    }
  } catch {
    // Older builds and missing catalogs still use the ordinary Ladder view.
  }
}
function selectSnapshot(event) {
  clearSharedSelection();
  snapshotRevision.value = event.target.value;
  index.value = hero.value = selectedBuild.value = null;
  page.value = 0;
  load();
}
const profileSnapshotPending = ref(null);
const profileSnapshotError = ref('');
function clearProfileSnapshotSwitch() {
  profileSnapshotPending.value = null;
  profileSnapshotError.value = '';
}
async function selectProfileSnapshot(event) {
  const revision = event.target.value;
  const league = ladderLeague.value;
  const heroId = hero.value?.hero;
  if (!heroId || revision === snapshotRevision.value) return;
  const next = ladderSnapshotChoice(league, snapshotDates.value, revision);
  if (revision && !next) return;
  clearProfileSnapshotSwitch();
  profileSnapshotPending.value = revision;
  const request = profileRequestVersion;
  const stillOpen = () =>
    request === profileRequestVersion &&
    league === ladderLeague.value &&
    hero.value?.hero === heroId &&
    profileSnapshotPending.value === revision;
  try {
    const result = await readLadderProfileView(heroId, () => readRankings(league, next));
    if (!stillOpen()) return;
    if (!result) {
      profileSnapshotError.value = 'missing';
      return;
    }
    requestVersion++;
    gearHover.value?.close();
    gearTip.value?.close();
    if (revision && next && !snapshotDates.value.some((entry) => entry.revision === revision)) {
      snapshotDates.value = [
        next,
        ...snapshotDates.value.filter((entry) => entry.day !== next.day),
      ].sort((a, b) => b.day.localeCompare(a.day));
    }
    snapshotRevision.value = revision;
    index.value = result.index;
    indexError.value = false;
    page.value = 0;
    void open(result.hero);
  } catch {
    if (stillOpen()) profileSnapshotError.value = 'unavailable';
  } finally {
    if (stillOpen()) profileSnapshotPending.value = null;
  }
}
let requestVersion = 0;
function switchLadder(event) {
  const league =
    event.target.value === 'archive'
      ? archive
      : leagueOptions.find((entry) => entry.id === event.target.value);
  if (!league) return;
  clearSharedSelection();
  ladderLeague.value = league;
  snapshotDates.value = [];
  snapshotRevision.value = '';
  loadSnapshotDates();
  index.value = hero.value = selectedBuild.value = null;
  reset();
  page.value = 0;
  load();
}
const index = ref(null),
  hero = ref(null),
  selectedBuild = ref(null),
  selectedSavedOnBuild = ref(null),
  selectedArchiveTree = ref(null),
  earlierBuild = ref(null),
  earlierArchiveTree = ref(null),
  showEarlierBuild = ref(false),
  indexError = ref(false),
  buildError = ref(false),
  archiveProfileLoading = ref(false),
  missingSnapshot = ref(false),
  query = ref(''),
  page = ref(0);
const buildFallback = computed(() => (showEarlierBuild.value ? earlierBuild.value : null));
const build = computed(() => buildFallback.value?.profile.build ?? selectedBuild.value);
const buildHero = computed(() => buildFallback.value?.hero ?? hero.value);
const profileSavedOnBuild = computed(() =>
  buildFallback.value
    ? treeVersion(buildFallback.value.profile.saved_on_build)
    : selectedSavedOnBuild.value,
);
const profileArchiveTree = computed(() =>
  buildFallback.value ? earlierArchiveTree.value : selectedArchiveTree.value,
);
const shownProfileUpdated = computed(
  () => buildFallback.value?.profile.updated_at ?? profileUpdated.value,
);
const buildMainSkill = computed(() => build.value?.main_skill || buildHero.value?.main_skill);
const treeViewKey = computed(
  () => hero.value?.hero + ':' + (buildFallback.value?.source.revision || 'selected'),
);
function toggleEarlierBuild() {
  gearHover.value?.close();
  gearTip.value?.close();
  showEarlierBuild.value = !showEarlierBuild.value;
}

const wikiPages = new Map(
  gameEntries.map((entry) => [
    (entry.category === 'bases' ? 'base' : entry.group) + '/' + entry.id,
    entry,
  ]),
);
const wiki = (kind, id) => wikiPages.get(kind + '/' + id);
const root = 'https://api.playbrokenoath.com/v1/';

const pretty = (id) =>
  String(id || '—')
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
const fmt = (n) => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 2 }).format(n);
const wholeStats = new Set([
  'Life',
  'Energy shield',
  'Mana',
  'Mana reserved',
  'Mana left',
  'Armour',
  'Evasion',
  'Str',
  'Dex',
  'Int',
  'Strength',
  'Dexterity',
  'Intelligence',
  'EHP',
]);
const formatSimStat = (stat, value) =>
  wholeStats.has(stat) && typeof value === 'number' ? fmt(Math.round(value)) : fmt(value);

const bodySlots = [
  'MainHand',
  'Helm',
  'OffHand',
  'Chest',
  'Ring1',
  'Gloves',
  'Ring2',
  'Amulet',
  'Boots',
  'Belt',
];
const archiveSummary = computed(() => Boolean(viewingArchive.value && hero.value && !build.value));
const baseSlots = new Map(gearCatalogue.bases.map((base) => [base.id, base.slot]));
const indexedGear = computed(() => {
  if (!archiveSummary.value) return (build.value?.items || []).map((item, i) => ({ item, i }));
  let rings = 0;
  return (hero.value.gear_keys || []).map(([base, unique, rarity], i) => {
    let slot = props.catalog?.baseFilters?.[base]?.[0] || baseSlots.get(base);
    if (slot === 'Ring') slot = ['Ring1', 'Ring2'][rings++] || 'Other';
    return { item: { base, unique, rarity, slot, forged: hero.value.gear_forge?.[i] }, i };
  });
});
const gearBonuses = computed(() => {
  const sums = new Map();
  const labels = {
    Str: ['Strength', 'Сила'],
    Dex: ['Dexterity', 'Ловкость'],
    Int: ['Intelligence', 'Интеллект'],
    Life: ['Life', 'Здоровье'],
    Mana: ['Mana', 'Мана'],
    EnergyShield: ['Energy shield', 'Энергетический щит'],
    Armour: ['Armour', 'Броня'],
    MoveSpeed: ['Movement speed', 'Скорость движения'],
    LifeRegen: ['Life regeneration', 'Регенерация здоровья'],
  };
  const elements = {
    Fire: ['Fire', 'Огонь'],
    Cold: ['Cold', 'Холод'],
    Lightning: ['Lightning', 'Молния'],
    Poison: ['Poison', 'Яд'],
    Elemental: ['Elemental', 'Стихии'],
  };
  const ru = locale.value === 'ru';
  for (const { item } of indexedGear.value) {
    for (const affix of item.affixes || []) {
      const def = props.catalog.affixStats?.[affix.id.toLowerCase()];
      if (!def || !Number.isFinite(affix.value)) continue;
      const [stat, mode, tags] = def;
      let label;
      if (stat === 'Resist' && mode === 'Flat' && tags.length === 1 && elements[tags[0]]) {
        label = (ru ? 'Сопротивление · ' : 'Resistance · ') + elements[tags[0]][Number(ru)];
      } else if (labels[stat] && !tags.length && mode === (stat === 'MoveSpeed' ? 'Inc' : 'Flat')) {
        label = labels[stat][Number(ru)];
      } else continue;
      const unit = stat === 'Resist' || mode === 'Inc' ? '%' : '';
      sums.set(label, {
        label,
        unit,
        kind: stat === 'Resist' ? tags[0] : stat,
        value: (sums.get(label)?.value ?? 0) + affix.value,
      });
    }
  }
  return [...sums.values()].sort((a, b) => a.label.localeCompare(b.label, locale.value));
});
const equipped = (slot) => indexedGear.value.filter((x) => x.item.slot === slot);
const occupiedSlots = computed(() => bodySlots.filter((slot) => equipped(slot).length));
const noMainEquipment = computed(() => occupiedSlots.value.length === 0);
const sparse = computed(() => occupiedSlots.value.length < 6);
const beltPotions = computed(() => {
  const b = build.value || {};
  const belt = Array.isArray(b.potions)
    ? b.potions
    : (b.items || []).filter((it) => /potion|flask/i.test(it.slot));
  return belt.map((p) =>
    pretty(
      typeof p === 'string' ? p : p?.unique && p.unique !== 'None' ? p.unique : p?.base || p?.id,
    ),
  );
});
const snapshotHelpDismissed = ref(false);
const skillDamage = computed(() =>
  Object.entries(build.value?.skill_damage || {})
    .filter(([, v]) => Number.isFinite(v) && v > 0)
    .sort((a, b) => b[1] - a[1]),
);
const aspectLabel = (aspect) => aspect?.trim().replace(/^./, (c) => c.toUpperCase());
const readable = (id) => id.replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const amount = (value) =>
  new Intl.NumberFormat(locale.value, { notation: 'compact', maximumFractionDigits: 2 }).format(
    value,
  );
const extraGear = computed(() => indexedGear.value.filter((x) => !bodySlots.includes(x.item.slot)));
const accessoryGroups = computed(() => {
  const groups = { Idol: [], DwarvenRune: [], Other: [] };
  for (const entry of extraGear.value) {
    const slot = entry.item.slot;
    groups[slot === 'Idol' || slot === 'DwarvenRune' ? slot : 'Other'].push(entry);
  }
  return groups;
});
const idolPositions = computed(() => placeIdols(accessoryGroups.value.Idol, inventorySizes));
const autoPlaced = computed(() =>
  accessoryGroups.value.Idol.some(
    ({ item }) => !Number.isInteger(item.gx) || !Number.isInteger(item.gy),
  ),
);
function sharedIndex(snapshot) {
  return {
    ...snapshot,
    equipmentTime: snapshot.time,
    heroes: snapshot.heroes.map((row) => withSimSource(snapshot.sim_provenance, row)),
  };
}
async function readRankings(league, row) {
  if (row) {
    const snapshot = await leagueFile(ladderSnapshotUrl(league.id, row.revision), 86400000);
    return sharedIndex(validateLadderSnapshot(snapshot, row));
  }
  if (league.snapshot) return sharedIndex(await leagueFile(league.snapshot, 86400000));
  const [shared, latest] = await Promise.allSettled([
    leagueIndex(league),
    leagueFile('https://api.playbrokenoath.com/v1/ladder/' + league.id + '.json', 900000),
  ]);
  const snapshot = shared.value,
    live = latest.value;
  if (!live && !snapshot) throw Error('Snapshot unavailable');
  if (!live) return { ...sharedIndex(snapshot), showingSavedRankings: true };
  if (
    useArchivedLadder(league, snapshot, live) ||
    (snapshot && Date.parse(snapshot.time) >= Date.parse(live.generated_at))
  )
    return sharedIndex(snapshot);
  const byId = new Map((snapshot?.heroes || []).map((h) => [h.hero, h]));
  const heroes = live.heroes.map((h) =>
    mergeLatestLadderRow(snapshot?.sim_provenance, byId.get(h.hero), h),
  );
  return {
    time: live.generated_at,
    equipmentTime: snapshot?.time,
    heroes,
    covered: heroes.filter((h) => Array.isArray(h.worn)).length,
  };
}
async function load() {
  const version = ++requestVersion;
  const league = ladderLeague.value;
  if (!league) return;
  const snapshot = selectedSnapshot.value;
  indexError.value = false;
  try {
    const rankings = await readRankings(league, snapshot);
    if (version !== requestVersion) return;
    index.value = rankings;
    if (!snapshot && !league.snapshot && hero.value) {
      const row = rankings.heroes.find((h) => h.hero === hero.value.hero);
      if (row && liveBuildPath(row) !== liveBuildPath(hero.value)) void open(row);
      else if (row) hero.value = row;
    }
  } catch {
    if (version === requestVersion) indexError.value = true;
  }
}
function price() {
  if (
    !viewingArchive.value &&
    ladderLeague.value.id === selectedLeague.id &&
    build.value?.items?.length &&
    hero.value
  )
    window.oath.appraise({
      hero: hero.value.hero,
      items: JSON.parse(JSON.stringify(build.value.items)),
    });
}
async function loadBuild(h) {
  if (
    !h.build?.startsWith('builds/' + ladderLeague.value.id + '/') ||
    !/^builds\/[a-z0-9-]+\/[\w-]+\/[a-f0-9]+\.json$/i.test(h.build)
  )
    throw Error('profile path');
  return leagueFile(root + h.build, 3600000);
}
let profileRequestVersion = 0;
async function open(h) {
  const keepExact =
    sharedTarget.value?.snapshot === selectedSnapshot.value?.revision &&
    sharedTarget.value?.hero === h.hero &&
    sharedTarget.value?.league === ladderLeague.value.id;
  clearProfileSnapshotSwitch();
  const version = ++profileRequestVersion;
  missingSharedBuild.value = false;
  shareFeedback.value = '';
  hero.value = h;
  byPrice.value = false;
  selectedBuild.value = null;
  selectedSavedOnBuild.value = null;
  selectedArchiveTree.value = null;
  earlierBuild.value = null;
  earlierArchiveTree.value = null;
  showEarlierBuild.value = false;
  profileUpdated.value = null;
  measured.value = null;
  buildError.value = false;
  missingSnapshot.value = keepExact
    ? !h.profile_archive
    : viewingArchive.value
      ? !h.build && !h.profile_archive
      : !liveBuildPath(h);
  archiveProfileLoading.value = viewingArchive.value && !missingSnapshot.value;
  if (missingSnapshot.value) return;
  const league = ladderLeague.value;
  const archived = viewingArchive.value;
  const saved = selectedSnapshot.value;
  const nowOpen = () =>
    version === profileRequestVersion &&
    league === ladderLeague.value &&
    hero.value?.hero === h.hero &&
    archived === viewingArchive.value &&
    saved?.revision === selectedSnapshot.value?.revision;
  try {
    const result =
      saved && h.profile_archive
        ? await readExactLadderProfile(league.id, saved.revision, h)
        : await loadBuild(h);
    if (!nowOpen()) return;
    if (archived && !isExactLadderProfile(result, h, league.id)) {
      buildError.value = true;
      return;
    }
    missingSnapshot.value = !result.build;
    profileUpdated.value = result.updated_at;
    measured.value = archived ? null : result.measured;
    selectedSavedOnBuild.value = treeVersion(result.saved_on_build);
    selectedBuild.value = result.build;
    if (saved && h.profile_archive) {
      void loadArchivedTree(league.id, saved, result, selectedArchiveTree, nowOpen);
      if (!keepExact) void offerEarlierBuild(league.id, saved, h, result, nowOpen);
    }
    price();
  } catch (error) {
    if (nowOpen()) {
      if (!archived && isArchivedLeague(league) && /^40[04]$/.test(error?.message))
        missingSnapshot.value = true;
      else buildError.value = true;
    }
  } finally {
    if (nowOpen()) archiveProfileLoading.value = false;
  }
}
async function loadArchivedTree(league, source, profile, target, active) {
  if (!profile.tree_archive || !active()) return;
  try {
    const tree = await readLadderObject(league, source.revision, profile.tree_archive, 800 * 1024);
    if (active()) target.value = exactArchivedTree(tree, profile);
  } catch {
    // The exact allocations remain visible without the matching topology.
  }
}
async function offerEarlierBuild(league, selected, row, profile, active) {
  const deadline = Date.now() + 12000;
  const withinBudget = () => active() && Date.now() < deadline;
  const alternative = await findEarlierEquippedLadderBuild({
    league,
    selected,
    row,
    profile,
    snapshots: snapshotDates.value,
    active: withinBudget,
    readSnapshot: (id, source) => leagueFile(ladderSnapshotUrl(id, source.revision), 86400000),
    readProfile: (id, source, hero) =>
      readLadderObject(id, source.revision, hero.profile_archive, 192 * 1024),
  });
  if (!alternative || !withinBudget()) return;
  gearHover.value?.close();
  gearTip.value?.close();
  earlierBuild.value = alternative;
  showEarlierBuild.value = true;
  void loadArchivedTree(
    league,
    alternative.source,
    alternative.profile,
    earlierArchiveTree,
    active,
  );
}
const canShareBuild = computed(
  () =>
    !viewingArchive.value ||
    (selectedSnapshot.value &&
      build.value &&
      /^[a-f0-9]{64}$/.test(buildHero.value?.profile_archive ?? '')),
);
const shareFeedback = ref('');
let feedbackTimer;
async function copyBuildLink() {
  const id = hero.value?.hero;
  if (!id || !canShareBuild.value) return;
  const capture = buildFallback.value?.source || selectedSnapshot.value;
  const route = {
    league: ladderLeague.value.id,
    hero: id,
    ...(capture ? { snapshot: capture.revision, time: capture.time } : {}),
  };
  let copied = false;
  try {
    copied = await window.oath.copySharedLadderLink(route);
  } catch {
    // The clipboard can be unavailable; leave the view usable and show feedback.
  }
  shareFeedback.value = t(copied ? 'Скопировано' : 'Не удалось скопировать ссылку');
  clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => (shareFeedback.value = ''), 1800);
}
const missingSharedBuild = ref(false);
const sharedFailure = ref('');
const sharedLoading = ref(false);
const sharedTarget = ref(null);
function clearSharedSelection() {
  sharedTarget.value = null;
  sharedFailure.value = '';
  if (sharedLoading.value) {
    sharedLoading.value = false;
    emit('sharedOpened');
  }
}
async function openSharedLadder(link) {
  const request = ++requestVersion;
  ++profileRequestVersion;
  ++historyRequestVersion;
  sharedTarget.value = link;
  sharedLoading.value = true;
  sharedFailure.value = '';
  missingSharedBuild.value = false;
  index.value = hero.value = selectedBuild.value = null;
  indexError.value = false;
  try {
    const { league, capture, rankings, found } = await resolveSharedLadder(
      leagueOptions,
      link,
      readRankings,
    );
    if (request !== requestVersion) return;
    ladderLeague.value = league;
    const canonical = capture?.revision === league.latestArchive?.revision;
    snapshotDates.value = capture && !canonical ? [capture] : [];
    snapshotRevision.value = capture && !canonical ? capture.revision : '';
    index.value = rankings;
    page.value = 0;
    void loadSnapshotDates();
    void open(found);
  } catch {
    if (request === requestVersion) sharedFailure.value = link.snapshot ? 'archive' : 'latest';
  } finally {
    if (request === requestVersion) {
      sharedLoading.value = false;
      emit('sharedOpened');
    }
  }
}
watch(
  () => props.link,
  (link) => {
    if (link?.league && link.hero) void openSharedLadder(link);
  },
);

watch(
  [() => props.link, index],
  ([link, rankings]) => {
    if (!link?.hero || link.league || !rankings) return;
    if (selectedSnapshot.value && !ladderLeague.value.latestArchive) {
      selectSnapshot({ target: { value: '' } });
      return;
    }
    const found = rankings.heroes.find((h) => h.hero === link.hero);
    missingSharedBuild.value = !found;
    if (found) open(found);
    else {
      hero.value = null;
      selectedBuild.value = null;
    }
    emit('sharedOpened');
  },
  { immediate: true },
);
async function openBuilder() {
  const b = build.value,
    h = hero.value;
  const plan = {
    classId: h.class,
    level: h.level,
    name: h.class + ' #' + h.rank,
    league: ladderLeague.value.id,
    rupture: h.rupture_level,
    mainSkill: b.main_skill || h.main_skill,
    passives: b.passive_nodes.filter((id) => !id.startsWith('start_')),
    bonusPoints: b.bonus_passive_points,
    gemLevels: b.gem_levels,
    gems: [
      ...new Set([...Object.keys(b.gem_levels), ...b.skills.map((s) => s.skill), ...b.hotbar]),
    ],
    hotbar: b.hotbar,
    dragonNodes: b.ascendancy?.nodes || [],
    dragonAspect: b.ascendancy?.aspect || '',
    sockets: b.skills.map((s) => ({
      skill: s.skill,
      supports: s.supports,
      conduit: s.conduit_link || '',
    })),
    items: b.items.map((i) => ({
      ...i,
      unique: i.unique || 'None',
      level: i.item_level,
      affixes: i.affixes.map((a) => ({ ...a, v: a.value, v2: a.value2 || 0 })),
    })),
  };
  const compressed = new Blob([JSON.stringify(plan)])
    .stream()
    .pipeThrough(new CompressionStream('deflate'));
  const bytes = new Uint8Array(await new Response(compressed).arrayBuffer());
  const encoded = btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
  window.oath.builder('BOP1.' + encoded);
}
const cls = ref(''),
  order = ref('rank');

const measured = ref(null);
const profileUpdated = ref(null);
const heroes = computed(() => index.value?.heroes || []);
const showTorment = computed(() => heroes.value.some((hero) => tormentLevel(hero) !== null));
const namesUnavailable = computed(
  () => heroes.value.length > 0 && !heroes.value.some(publishedCharacterName),
);
const searchLabel = computed(() =>
  t(namesUnavailable.value ? 'Класс, навык или ID' : 'Ник, класс, навык или ID'),
);
const label = (id) => art.names[id] || pretty(id);
const wornName = (id) =>
  props.catalog.uniques?.[id]?.[0] || props.catalog.bases?.[id] || pretty(id);
const pickRules = ref(
  ['skill', 'support']
    .filter((kind) => props.link?.[kind])
    .map((kind) => ({ kind, id: props.link[kind], exclude: false })),
);
function reset() {
  minimums.value = {};
  pickRules.value = [];
  query.value = '';
  cls.value = '';
  sortBy('rank', false);
  if (props.worn) emit('clear');
}
const minimums = ref({});
const activeMinimums = computed(() =>
  Object.entries(minimums.value).filter(([, v]) => Number.isFinite(v) && v >= 0),
);
const ascending = ref(true);
const columns = computed(() => [
  ['rank', '#'],
  ['class_rank', t('№ в классе')],
  ['hero', t('Персонаж')],
  ['level', t('Уровень')],
  ['rupture_level', 'RL'],
  ...(showTorment.value ? [['best_torment', t('Мучение')]] : []),
  ['main_skill', t('Основной навык')],
  ['guardian_dps_median', locale.value === 'ru' ? 'DPS по Стражу' : 'Guardian DPS'],
  ['sim_dps', locale.value === 'ru' ? 'Расчётный DPS' : 'Simulated DPS'],
  ['ehp', 'EHP'],
  ['gear_value', t('Стоимость снаряжения')],
]);
function sortBy(field, toggle = true) {
  ascending.value =
    toggle && order.value === field
      ? !ascending.value
      : ['rank', 'class_rank', 'hero', 'main_skill'].includes(field);
  order.value = field;
  page.value = 0;
}
function compareHeroes(a, b) {
  const field = order.value;
  if (field === 'class_rank') return compareClassRanks(a, b, ascending.value);
  if (field === 'gear_value') return compareGearValues(a, b, gearValues.value, ascending.value);
  if (field === 'rupture_level') return compareRuptureProgress(a, b, ascending.value);
  if (field === 'best_torment') return compareTormentProgress(a, b, ascending.value);
  if (a[field] == null || b[field] == null)
    return Number(a[field] == null) - Number(b[field] == null) || a.rank - b.rank;
  const display = (h) =>
    field === 'hero'
      ? [h.class, aspectLabel(h.ascendancy), publishedCharacterName(h) || h.hero].join(' ')
      : label(h.main_skill);
  const diff = ['hero', 'main_skill'].includes(field)
    ? display(a).localeCompare(display(b), locale.value, { numeric: true })
    : a[field] - b[field];
  return (ascending.value ? diff : -diff) || a.rank - b.rank;
}
const skillRows = computed(() =>
  (
    build.value?.skills ||
    (archiveSummary.value
      ? Object.entries(hero.value.skill_links || {}).map(([skill, supports]) => ({
          skill,
          supports,
        }))
      : [])
  )
    .filter((s) => s.skill && s.skill !== 'hidden')
    .sort(
      (a, b) =>
        Number(b.skill === buildMainSkill.value) - Number(a.skill === buildMainSkill.value) ||
        (b.supports?.filter((x) => x && x !== 'hidden' && x !== 'None').length || 0) -
          (a.supports?.filter((x) => x && x !== 'hidden' && x !== 'None').length || 0),
    ),
);
const shortDps = (n) =>
  new Intl.NumberFormat(locale.value, { notation: 'compact', maximumFractionDigits: 2 }).format(n);
const characterLabel = (h) => publishedCharacterName(h) || 'ID ' + h.hero.slice(0, 8);
const baseHeroes = computed(() =>
  heroes.value.filter(
    (h) =>
      activeMinimums.value.every(([field, min]) => {
        const gear = field === 'gear_value' ? gearValues.value[h.hero] : null;
        const value = field === 'gear_value' ? (gear?.count ? gear.value : null) : h[field];
        return value != null && value >= min;
      }) &&
      (!cls.value || h.class === cls.value) &&
      (!props.worn || h.worn?.includes(props.worn)) &&
      [characterLabel(h), h.hero, h.class, h.ascendancy, label(h.main_skill), h.rank]
        .join(' ')
        .toLowerCase()
        .includes(query.value.trim().toLowerCase()),
  ),
);
const facetIndex = computed(() => new Map(heroes.value.map((h) => [h.hero, buildFacets(h)])));
const filteredHeroes = computed(() =>
  pickRules.value.length
    ? baseHeroes.value.filter((h) => {
        const f = facetIndex.value.get(h.hero);
        return f && matchesPicks(f, pickRules.value);
      })
    : baseHeroes.value,
);
const cohort = computed(() =>
  filteredHeroes.value.map((h) => facetIndex.value.get(h.hero)).filter(Boolean),
);
const pickLabel = (kind, id) => (['item', 'unique'].includes(kind) ? wornName(id) : label(id));
const uniqueLines = new Map(gearCatalogue.uniques.map((u) => [u.id, u.lines]));
const modLabels = new Map(gearCatalogue.mods.map((m) => [m.id, m.label]));
const gearTip = ref(null);
const gearHover = ref(null);
function archivePreview(e, item, details = false) {
  if (details) gearHover.value.close();
  const lines = (uniqueLines.get(item.unique) || []).filter(hasDisplayableUniqueMod);
  (details ? gearTip : gearHover).value.show(e.currentTarget, {
    title: wornName(item.unique || item.base),
    kind: [item.rarity && t(item.rarity), wornName(item.base)].filter(Boolean).join(' · '),
    imageSrc: itemIcon(item.base, item.unique),
    uid: item.unique,
    unique: !!item.unique,
    market: [item.base, item.unique || '', item.rarity],
    usage: lines.length ? t('В снимке нет данных о модификаторах') : '',
    imp: lines.map((line) => ({
      text: formatUniqueMod(line),
      tags: [locale.value === 'ru' ? 'Каталог' : 'Catalog'],
    })),
  });
}
function gearPreview(e, item, i, details = false) {
  if (archiveSummary.value) return archivePreview(e, item, details);
  if (details) gearHover.value.close();
  const mods = (item.affixes || []).map((a, j) => {
    if (!a?.id) return null;
    const key = a.id.toLowerCase();
    const ordinary = key.replace(/^riven95_/, '');
    const type = props.catalog.modTypes?.[key] || props.catalog.modTypes?.[ordinary];
    const ordinal = /^unique:(\d+)$/.exec(key);
    const line = ordinal && uniqueLines.get(item.unique?.toLowerCase())?.[Number(ordinal[1])];
    if (line && !hasDisplayableUniqueMod(line) && !a.value && !a.value2) return null;
    const template = line?.description || line?.label || modLabels.get(ordinary);
    const text =
      template &&
      template
        .replace(/\bX\b|\{v\}/g, String(a.value ?? '…'))
        .replace(/\bY\b/g, String(a.value2 ?? '…'))
        .replace(/\+-(?=\d)/g, '-')
        .replace(/\{n\}\|plural\(one=([^,]+),other=([^)]*)\)/g, (_, one, other) =>
          a.value === 1 ? one : other,
        );
    const tag = [
      a.vow ||
      (a.vow == null &&
        item.rarity?.toLowerCase() === 'unique' &&
        ['Prefix', 'Suffix'].includes(type) &&
        !a.crafted &&
        !a.oath)
        ? 'Vow'
        : '',
      a.oath ? 'Oath' : '',
      a.crafted ? 'Crafted' : '',
      a.id.startsWith('unique:') ? 'Unique' : type,
    ].filter(Boolean);
    if (a.id.startsWith('riven95_')) tag.push('T0');
    else if (!a.id.startsWith('unique:') && Number.isInteger(a.tier) && a.tier >= 0)
      tag.push('T' + (a.tier + 1));
    return {
      text:
        text ||
        estimates.value?.[i]?.mods?.[j] ||
        [pretty(a.id), a.value].filter((part) => part != null && part !== '').join(' · '),
      tags: tag,
    };
  });
  (details ? gearTip : gearHover).value.show(e.currentTarget, {
    title: name(item),
    market: [item.base, item.unique || '', item.rarity],
    kind: [itemSubtitle(item), item.item_level > 0 && 'ilvl ' + item.item_level]
      .filter(Boolean)
      .join(' · '),
    unique: !!item.unique,
    uid: item.unique,
    imageSrc: itemIcon(item.base, item.unique || ''),
    imp: [
      ...(props.catalog.implicits?.[item.base] || []).map((text) => ({ text, tags: ['Implicit'] })),
      ...mods.filter(Boolean),
    ],
  });
}
function pickPreview(kind, id) {
  if (['skill', 'main', 'other', 'support'].includes(kind))
    return wiki(kind === 'support' ? 'support' : 'active', id);
  const unique = props.catalog.uniques?.[id];
  const base = wiki('base', unique?.[1] || id);
  if (!unique) return base;
  return {
    ...base,
    title: unique[0],
    kind: 'Unique · ' + (base?.title || wornName(unique[1])),
    imageSrc: itemIcon(unique[1], id),
    imp: [
      ...(base?.imp || []).map((text) => ({ text, tags: ['Implicit'] })),
      ...(props.catalog.uniqueMods?.[id] || []).map((line) => ({
        text: line.replace(/\{[a-z0-9]+\}/gi, '#'),
        tags: ['Unique'],
      })),
    ],
    unique: true,
    uid: id,
    market: [unique[1], id],
    wiki: base,
  };
}
watch(pickRules, () => (page.value = 0));
const list = computed(() => [...filteredHeroes.value].sort(compareHeroes));
const pageCount = computed(() => Math.ceil(list.value.length / 50));
watch(pageCount, (count) => {
  page.value = Math.min(page.value, Math.max(0, count - 1));
});
const visibleHeroes = computed(() => list.value.slice(page.value * 50, (page.value + 1) * 50));
const leagueGearMarket = computed(() =>
  ladderLeague.value.id === props.marketLeagueId ? props.gearMarket : null,
);
const gearValues = useLadderValues(
  heroes,
  computed(() =>
    viewingArchive.value
      ? []
      : activeMinimums.value.some(([field]) => field === 'gear_value')
        ? heroes.value
        : order.value === 'gear_value'
          ? filteredHeroes.value
          : visibleHeroes.value,
  ),
  () => leagueGearMarket.value,
  loadBuild,
);
watch([cls, query, order, activeMinimums], () => (page.value = 0));
watch([index, showTorment], ([rankings, present]) => {
  if (rankings && !present && order.value === 'best_torment') sortBy('rank', false);
});
function icon(kind, id) {
  const sheet = art[kind],
    i = kind === 'class' ? sheet.order.indexOf(id) : sheet.idx[id];
  if (i == null || i < 0) return null;
  const cols = sheet.cols || sheet.order.length,
    rows = sheet.rows || 1;
  return {
    backgroundImage: 'url(./ladder-art/' + kind + '.webp)',
    backgroundSize: cols * 100 + '% ' + rows * 100 + '%',
    backgroundPosition:
      (100 * (i % cols)) / Math.max(1, cols - 1) +
      '% ' +
      (100 * Math.floor(i / cols)) / Math.max(1, rows - 1) +
      '%',
  };
}
const classShares = computed(() => summarizeClasses(filteredHeroes.value, art.class.order));
const estimates = computed(() => {
  if (
    viewingArchive.value ||
    ladderLeague.value.id !== selectedLeague.id ||
    !hero.value ||
    props.appraisal?.hero !== hero.value.hero
  )
    return [];
  return (props.appraisal.items ?? []).map((estimate, i) => {
    const old = datedUniqueQuote(props.historyData, build.value?.items?.[i]);
    return estimate.price == null && old ? { ...estimate, ...old } : estimate;
  });
});
const archivedPrices = computed(() =>
  viewingArchive.value
    ? indexedGear.value.map(({ item }) => leagueGearMarket.value?.prices.get(itemGearKey(item)))
    : [],
);
const archivePriced = computed(() => archivedPrices.value.filter(Boolean));
const archiveGearTotal = computed(() => archivePriced.value.reduce((sum, p) => sum + p.value, 0));
const unknownForgeNote = computed(() =>
  locale.value === 'ru'
    ? 'Вариант части уникальных предметов не подтверждён'
    : 'Forge variant is unknown for some unique items',
);
function slotPrice(i) {
  if (viewingArchive.value) {
    const value = archivedPrices.value[i]?.value;
    return value == null ? {} : { riven: value, estimate: { approx: value } };
  }
  return { estimate: estimates.value[i], rate: props.catalog.exchange?.rivenstone?.rate };
}
const byPrice = ref(false);
const showFilters = ref(false);
const filterCount = computed(
  () =>
    pickRules.value.length +
    activeMinimums.value.length +
    Number(Boolean(cls.value)) +
    Number(Boolean(query.value.trim())) +
    Number(Boolean(props.worn)),
);
const gearByPrice = computed(() => {
  const value = (i) => estimates.value[i]?.price ?? estimates.value[i]?.approx ?? -1;
  return [...indexedGear.value].sort((a, b) => value(b.i) - value(a.i) || a.i - b.i);
});
const emptyValuation = computed(() => {
  const ru = locale.value === 'ru';
  if (!build.value?.items?.length) return ru ? 'Нет данных об экипировке' : 'No equipment data';
  if (ladderLeague.value.id !== selectedLeague.id)
    return ru ? 'Оценка доступна в выбранной лиге' : 'Prices available in the selected league';
  if (props.appraisal?.hero !== hero.value?.hero || !Array.isArray(props.appraisal?.items))
    return ru ? 'Оценка ещё не получена' : 'Awaiting appraisal';
  return ru ? 'Нет цен для оценки' : 'No prices available';
});
const priced = computed(() => estimates.value.filter((x) => x.price != null));
const total = computed(() => priced.value.reduce((sum, x) => sum + x.price, 0));
const approximated = computed(() =>
  estimates.value.filter((x) => x.price == null && x.approx != null),
);
const combined = computed(() => approximated.value.reduce((sum, x) => sum + x.approx, total.value));
const baseName = (item) =>
  wiki('base', item.base.toLowerCase())?.title ||
  props.catalog.bases[item.base.toLowerCase()] ||
  pretty(item.base);
const name = (item) => props.catalog.uniques[item.unique?.toLowerCase()]?.[0] || baseName(item);
function frameSize(item) {
  const [width, height] = inventorySizes[item.base.toLowerCase()] || [1, 1];
  return { '--cells-wide': width, '--cells-tall': height };
}
function itemSubtitle(item) {
  const uid = item.unique?.toLowerCase();
  return [
    t(item.rarity),
    baseName(item),
    uid && item.rarity?.toLowerCase() === 'unique'
      ? props.catalog.primalUniques?.includes(uid)
        ? 'Primal'
        : t('Обычный уник')
      : '',
  ]
    .filter(Boolean)
    .join(' · ');
}
watch(
  () => props.worn,
  () => {
    clearProfileSnapshotSwitch();
    hero.value = null;
    selectedBuild.value = null;
    page.value = 0;
    query.value = '';
  },
);
watch([query, index], ([text, rankings]) => {
  const match = /^oathtools:\/\/build\/([a-z0-9-]+)\/([a-f0-9]{16})\/?$/i.exec(text.trim());
  if (!match || match[1] !== ladderLeague.value.id || !rankings) return;
  const found = rankings.heroes.find((h) => h.hero === match[2].toLowerCase());
  missingSharedBuild.value = !found;
  if (found) {
    query.value = '';
    open(found);
  }
});

watch(() => props.catalog.date, price);
let refreshTimer;
function refreshVisible() {
  if (!document.hidden) {
    loadSnapshotDates();
    if (!selectedSnapshot.value && !sharedFailure.value && !sharedLoading.value) load();
  }
}
onMounted(() => {
  if (props.link?.league && props.link.hero) void openSharedLadder(props.link);
  else {
    loadSnapshotDates();
    load();
  }
  refreshTimer = setInterval(refreshVisible, 300000);
  document.addEventListener('visibilitychange', refreshVisible);
});
onUnmounted(() => {
  profileRequestVersion++;
  requestVersion++;
  clearTimeout(feedbackTimer);
  clearInterval(refreshTimer);
  document.removeEventListener('visibilitychange', refreshVisible);
});
function stepBack() {
  clearProfileSnapshotSwitch();
  if (!hero.value) return false;
  hero.value = null;
  selectedBuild.value = null;
  return true;
}
const bookmark = computed(
  () =>
    hero.value && {
      route: { section: 'ladder', hero: hero.value.hero },
      title: [hero.value.class, aspectLabel(hero.value.ascendancy), characterLabel(hero.value)]
        .filter(Boolean)
        .join(' · '),
      icon: './ladder-art/rank.svg',
    },
);
defineExpose({ stepBack, bookmark });
const summaryDate = computed(
  () =>
    new Intl.DateTimeFormat(locale.value, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
);
function simContextLabel(row, displayedProfileTime) {
  const state = simContextState(row, displayedProfileTime);
  if (state === 'different') return t('Снимок другого билда или уровня разлома');
  if (state === 'unknown') return t('Версия билда для расчёта неизвестна');
  return '';
}
function simDpsScaleLabel(row) {
  const scale = simDpsScale(row);
  if (scale === 'before-110') return t('Шкала Sim DPS до патча 110');
  if (scale === 'from-110') return t('Шкала Sim DPS с патча 110');
  return '';
}
function simNote(row, displayedProfileTime) {
  const warning = t('Оценка Builder, не замер в бою');
  const source = row.simSource;
  const rl = row.sim_context?.rupture_level;
  const profileTime = row.sim_context?.profile_updated_at;
  return [
    warning,
    source
      ? 'Builder ' + source.revision + ' · Patch ' + source.patch
      : t('Версия расчёта неизвестна'),
    row.sim_skill ? label(row.sim_skill) : '',
    source && row.sim_skill
      ? t('Первое поддерживаемое умение по недавнему урону, не максимум')
      : '',
    Number.isSafeInteger(rl) && rl > 0 ? 'RL ' + rl : '',
    Number.isFinite(Date.parse(profileTime))
      ? viewingArchive.value
        ? formatLadderSnapshotTime(profileTime)
        : shortStamp(profileTime)
      : '',
    simContextLabel(row, displayedProfileTime),
  ]
    .filter(Boolean)
    .join(' · ');
}
const detailSimTime = computed(() => {
  const value = hero.value?.sim_context?.profile_updated_at;
  return Number.isFinite(Date.parse(value)) ? formatLadderSnapshotTime(value) : '';
});
const detailSimContext = computed(() =>
  hero.value ? simContextLabel(hero.value, build.value ? profileUpdated.value : undefined) : '',
);
const simulatedSkills = computed(() =>
  build.value && !buildFallback.value && profileUpdated.value
    ? ladderDamageMix(hero.value, simContextState(hero.value, profileUpdated.value), [
        ...skillDamage.value.map(([id]) => id),
        hero.value?.sim_skill,
      ])
    : [],
);
const leagueSummary = computed(() => summarizeLadder(index.value?.heroes ?? []));
const leagueSummaryMetrics = computed(() => [
  [
    t('Лучший DPS по стражу'),
    leagueSummary.value.guardianDps,
    leagueSummary.value.leaders.guardianDps,
    t('Игровая медиана'),
  ],
  [
    t('Лучший расчётный DPS'),
    leagueSummary.value.simDps,
    leagueSummary.value.leaders.simDps,
    t('Оценка Builder, не замер в бою'),
  ],
  [
    t('Максимальный EHP'),
    leagueSummary.value.ehp,
    leagueSummary.value.leaders.ehp,
    t('Оценка Builder'),
  ],
]);
function shortStamp(value) {
  const date = new Date(value);
  return value == null || value === '' || !Number.isFinite(date.getTime())
    ? '—'
    : summaryDate.value.format(date);
}
</script>
<template>
  <article class="ladder">
    <template v-if="!hero"
      ><header class="lad-intro">
        <div>
          <h1>{{ t('Ладдер') }}</h1>
          <select
            :value="ladderLeague?.snapshot ? 'archive' : ladderLeague?.id"
            :aria-label="t('Лига')"
            @change="switchLadder"
          >
            <option
              v-for="league in leagueOptions.filter((entry) => !entry.latestArchive)"
              :key="league.id"
              :value="league.id"
            >
              {{ league.displayName || league.name }}
            </option>
            <optgroup :label="t('Архив')">
              <option
                v-for="league in leagueOptions.filter((entry) => entry.latestArchive)"
                :key="league.id"
                :value="league.id"
              >
                {{ league.name }}
              </option>
              <option value="archive">{{ archive.name }}</option>
            </optgroup>
          </select>
          <label v-if="snapshotDates.length" class="lad-wayback">
            <span>{{ locale === 'ru' ? 'История' : 'Wayback' }}</span>
            <select
              :value="snapshotRevision"
              aria-label="Ladder history (UTC)"
              @change="selectSnapshot"
            >
              <option value="">
                {{
                  ladderLeague?.latestArchive
                    ? formatLadderSnapshotTime(ladderLeague.latestArchive.time)
                    : locale === 'ru'
                      ? 'Последний'
                      : 'Latest'
                }}
              </option>
              <option v-for="entry in snapshotDates" :key="entry.revision" :value="entry.revision">
                {{ formatLadderSnapshotTime(entry.time) }}
              </option>
            </select>
          </label>
        </div>
        <dl v-if="index" class="lad-data-strip">
          <div>
            <dt>{{ viewingArchive ? t('Архивный снимок') : t('Рейтинг') }}</dt>
            <dd>
              <time
                :datetime="index.time"
                :title="
                  viewingArchive
                    ? formatLadderSnapshotTime(index.time)
                    : localTime(index.time, locale)
                "
              >
                {{ viewingArchive ? formatLadderSnapshotTime(index.time) : shortStamp(index.time) }}
              </time>
            </dd>
          </div>
          <div
            v-if="
              !index.equipmentTime || Date.parse(index.equipmentTime) !== Date.parse(index.time)
            "
          >
            <dt>{{ t('Срез экипировки') }}</dt>
            <dd>
              <time
                v-if="index.equipmentTime"
                :datetime="index.equipmentTime"
                :title="
                  viewingArchive
                    ? formatLadderSnapshotTime(index.equipmentTime)
                    : localTime(index.equipmentTime, locale)
                "
              >
                {{
                  viewingArchive
                    ? formatLadderSnapshotTime(index.equipmentTime)
                    : shortStamp(index.equipmentTime)
                }}
              </time>
              <template v-else>{{ t('Нет данных') }}</template>
            </dd>
          </div>
          <div>
            <dt>{{ t('Профили загружены') }}</dt>
            <dd>
              {{ Number.isFinite(index.covered) ? fmt(index.covered) : '—' }} /
              {{ fmt(index.heroes.length) }}
            </dd>
          </div>
          <div v-if="selectedSnapshot && index.profile_archive_coverage">
            <dt>{{ t('Полные архивные билды') }}</dt>
            <dd>
              {{ fmt(index.profile_archive_coverage.saved) }} /
              {{ fmt(index.profile_archive_coverage.public) }}
            </dd>
          </div>
        </dl>
        <p
          v-if="!viewingArchive && index?.showingSavedRankings"
          class="lad-saved-rankings-note"
          role="status"
        >
          {{ t('Текущий рейтинг недоступен. Показан сохранённый снимок.') }}
        </p>
      </header>
      <p v-if="leagueGearMarket" class="snapshot-note lad-gear-quote">
        <strong>{{
          locale === 'ru' ? 'Цены экипировки по аналогам' : 'Comparable gear prices'
        }}</strong>
        <time :datetime="leagueGearMarket.time">{{
          formatLadderSnapshotTime(leagueGearMarket.time)
        }}</time>
        <span v-if="leagueGearMarket.delayed">{{
          locale === 'ru' ? 'Данные запаздывают' : 'Delayed quotes'
        }}</span>
        <span v-else-if="leagueGearMarket.saved">{{
          locale === 'ru' ? 'Сохранённые цены' : 'Saved quotes'
        }}</span>
        <span v-if="leagueGearMarket.capped">{{
          locale === 'ru' ? 'Неполная выборка' : 'Partial market sample'
        }}</span>
      </p>
      <p v-else-if="selectedSnapshot" class="snapshot-note">
        {{
          locale === 'ru' ? 'Нет текущих цен для этой лиги' : 'No current prices for this league'
        }}
      </p>
      <p
        v-if="index && (snapshotDates.length || viewingArchive) && leagueSummary.simDps"
        class="snapshot-note"
      >
        {{
          t(
            'В патче 110 изменилась шкала Sim DPS. Скачок между шкалами не означает усиление билда.',
          )
        }}
      </p>
      <dl v-if="index" class="lad-league-summary">
        <div>
          <dt>{{ t('Героев в рейтинге') }}</dt>
          <dd>{{ fmt(leagueSummary.ranked) }}</dd>
          <small>{{ t('С закрытым разломом') }}</small>
        </div>
        <div>
          <dt>{{ t('Самый глубокий разлом') }}</dt>
          <dd>
            <button
              v-if="leagueSummary.deepest?.hero"
              type="button"
              class="summary-profile"
              :aria-label="
                t('Самый глубокий разлом') + ': ' + characterLabel(leagueSummary.deepest)
              "
              @click="open(leagueSummary.deepest)"
            >
              {{ formatRuptureProgress(leagueSummary.deepest) }} <span aria-hidden="true">↗</span>
            </button>
            <template v-else>{{
              leagueSummary.deepest ? formatRuptureProgress(leagueSummary.deepest) : '—'
            }}</template>
          </dd>
        </div>
        <div v-for="[title, value, leader, note] in leagueSummaryMetrics" :key="title">
          <dt>{{ title }}</dt>
          <dd :title="value == null ? '' : fmt(value)">
            <button
              v-if="leader?.hero"
              type="button"
              class="summary-profile"
              :aria-label="title + ': ' + characterLabel(leader)"
              @click="open(leader)"
            >
              {{ shortDps(value) }} <span aria-hidden="true">↗</span>
            </button>
            <template v-else>{{ value == null ? '—' : shortDps(value) }}</template>
          </dd>
          <small>{{ value == null ? t('Нет данных') : note }}</small>
        </div>
      </dl>
      <button v-if="worn" @click="$emit('clear')">
        {{ t('Кто носит') }} · {{ catalog.uniques[worn]?.[0] || pretty(worn) }} ×
      </button>
      <details v-if="index" class="lad-meta" open>
        <summary>{{ t('Классы') }} · {{ cls || t('Все классы') }}</summary>
        <div class="class-portraits">
          <button
            v-for="c in classShares"
            :key="c.id"
            :aria-pressed="cls === c.id"
            :title="fmt(c.count) + ' / ' + fmt(filteredHeroes.length)"
            @click="cls = cls === c.id ? '' : c.id"
          >
            <i :style="icon('class', c.id)"></i><strong>{{ c.id }}</strong
            ><small>{{ c.share == null ? '—' : fmt(c.share) + '%' }}</small>
          </button>
        </div>
      </details>
      <div v-if="index" class="build-browser" :class="{ 'filters-open': showFilters }">
        <button
          v-if="index"
          class="filter-toggle"
          :aria-expanded="showFilters"
          aria-controls="ladder-pick-filters"
          @click="showFilters = !showFilters"
        >
          {{ t('Фильтры билдов') }} {{ filterCount || '' }}
          {{ showFilters ? '▴' : '▾' }}
        </button>
        <div v-if="index" id="ladder-pick-filters">
          <LadderPicks
            :profiles="cohort"
            :rules="pickRules"
            :label-for="pickLabel"
            :preview-for="pickPreview"
            @wiki="emit('wiki', $event)"
            @market="emit('market', $event)"
            @change="pickRules = $event"
          >
            <div class="build-search-controls">
              <input
                v-model="query"
                type="search"
                :placeholder="searchLabel"
                :aria-label="searchLabel"
                :aria-describedby="namesUnavailable ? 'ladder-name-availability' : undefined"
              />
              <details class="stat-limits">
                <summary>
                  {{ locale === 'ru' ? 'Минимальные значения' : 'Minimum values'
                  }}<b v-if="activeMinimums.length"> · {{ activeMinimums.length }}</b>
                </summary>
                <label
                  v-for="[field, title] in columns.filter(
                    ([id]) => !['rank', 'class_rank', 'hero', 'main_skill'].includes(id),
                  )"
                  :key="field"
                  class="ehp-filter"
                >
                  {{ title
                  }}<input
                    v-model.number="minimums[field]"
                    type="number"
                    min="0"
                    step="any"
                    placeholder="—"
                  />
                </label>
              </details>
              <button v-if="filterCount" @click="reset">
                {{ t('Сбросить фильтры') }}
              </button>
            </div></LadderPicks
          >
        </div>
        <section class="build-results">
          <header class="lad-filters result-tools">
            <strong
              >{{ t('Персонажи') }} <small>{{ fmt(list.length) }}</small></strong
            >
            <small v-if="namesUnavailable" id="ladder-name-availability" class="name-availability">
              {{ t('В публичном рейтинге этой лиги нет имён. Ищите по классу, навыку или ID.') }}
            </small>
          </header>
          <table>
            <thead>
              <tr>
                <th
                  v-for="[field, title] in columns"
                  :key="field"
                  :aria-sort="order === field ? (ascending ? 'ascending' : 'descending') : 'none'"
                >
                  <button
                    class="sim-sort"
                    :class="{ 'class-rank-sort': field === 'class_rank' }"
                    :aria-label="field === 'class_rank' ? t('Место в классе') : undefined"
                    :title="field === 'class_rank' ? t('Место в классе') : undefined"
                    @click="sortBy(field)"
                  >
                    {{ field === 'rupture_level' ? t('Разлом') : title }}
                    {{ order === field ? (ascending ? '↑' : '↓') : '↕' }}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="!list.length && !indexError">
                <td :colspan="columns.length" class="nohits">
                  {{ t('Нет совпадений') }}
                  <button v-if="filterCount" @click="reset">
                    {{ t('Сбросить фильтры') }}
                  </button>
                </td>
              </tr>
              <tr v-for="h in visibleHeroes" :key="h.hero">
                <td>{{ h.rank }}</td>
                <td class="class-rank">{{ classRank(h) ?? '—' }}</td>
                <td>
                  <button
                    class="character-label"
                    :disabled="!viewingArchive && (!h.has_build || !h.build)"
                    @click="open(h)"
                  >
                    <i class="sprite" :style="icon('class', h.class)"></i
                    ><span
                      >{{ h.class
                      }}<template v-if="aspectLabel(h.ascendancy)">
                        · {{ aspectLabel(h.ascendancy) }}</template
                      ></span
                    >
                  </button>
                  <small class="hero-name" :title="h.hero">{{ characterLabel(h) }}</small>
                </td>
                <td>{{ h.level ?? '—' }}</td>
                <td>{{ formatRuptureProgress(h) }}</td>
                <td v-if="showTorment">{{ tormentLevel(h) ?? '—' }}</td>
                <td>
                  <i
                    v-if="icon('gem', h.main_skill)"
                    class="sprite"
                    :style="icon('gem', h.main_skill)"
                  ></i
                  >{{ label(h.main_skill) }}
                </td>
                <td>{{ h.guardian_dps_median != null ? fmt(h.guardian_dps_median) : '—' }}</td>
                <td
                  class="sim-cell"
                  :title="
                    h.sim_dps != null
                      ? [fmt(h.sim_dps), simNote(h), simDpsScaleLabel(h)]
                          .filter(Boolean)
                          .join(' · ')
                      : ''
                  "
                >
                  {{ h.sim_dps != null ? shortDps(h.sim_dps) : '—'
                  }}<small v-if="h.sim_skill && h.sim_skill !== h.main_skill">{{
                    label(h.sim_skill)
                  }}</small>
                  <small v-if="h.sim_dps != null && simContextState(h) === 'different'">{{
                    t('Снимок')
                  }}</small>
                </td>
                <td class="sim-cell" :title="h.ehp != null ? simNote(h) : ''">
                  {{ h.ehp == null ? '—' : amount(h.ehp) }}
                  <small v-if="h.ehp != null && simContextState(h) === 'different'">{{
                    t('Снимок')
                  }}</small>
                </td>
                <td class="gear-estimate">
                  <template v-if="gearValues[h.hero]?.count">
                    <span
                      class="gear-amount"
                      :title="gearValues[h.hero].unknownVariant ? unknownForgeNote : undefined"
                      >≈ {{ fmt(gearValues[h.hero].value) }}
                      <img
                        class="value-coin"
                        :src="coinIcon('rivenstone')"
                        :alt="coinName('rivenstone')" /></span
                    ><small :title="t('Оценено предметов')"
                      >{{ gearValues[h.hero].count }} / {{ gearValues[h.hero].total }}</small
                    ></template
                  ><template v-else>—</template>
                </td>
              </tr>
            </tbody>
          </table>
          <nav v-if="pageCount > 1">
            <button :aria-label="t('Предыдущая')" :disabled="!page" @click="page--">‹</button
            >{{ page + 1 }} / {{ pageCount
            }}<button
              :aria-label="t('Следующая')"
              :disabled="page + 1 >= pageCount"
              @click="page++"
            >
              ›
            </button>
          </nav>
        </section>
      </div> </template
    ><template v-else
      ><button
        @click="
          hero = null;
          selectedBuild = null;
          buildError = false;
        "
      >
        {{ t('Ладдер') }} › {{ t('Персонажи') }}
      </button>
      <header class="character-head lad-profile-header">
        <div class="character-identity">
          <i :style="icon('class', hero.class)"></i>
          <div>
            <small>{{ ladderLeague.displayName || ladderLeague.name }} · #{{ hero.rank }}</small>
            <h1>
              {{ hero.class }}
              <span v-if="aspectLabel(hero.ascendancy)">· {{ aspectLabel(hero.ascendancy) }}</span>
            </h1>
            <small class="hero-name" :title="hero.hero">{{ characterLabel(hero) }}</small>
            <span
              >{{ t('Уровень') }} {{ hero.level ?? '—' }} · RL {{ hero.rupture_level ?? '—' }}</span
            >
          </div>
        </div>
        <div v-if="viewingArchive && indexedGear.length" class="valuation lad-archive-value">
          <header>
            {{
              locale === 'ru' ? 'Текущая стоимость по аналогам' : 'Current value from comparables'
            }}
          </header>
          <div v-if="archivePriced.length" class="valuation-price">
            <b
              >≈ {{ fmt(archiveGearTotal) }}
              <img :src="coinIcon('rivenstone')" alt="Rivenstone" title="Rivenstone" />
            </b>
          </div>
          <span v-else>{{ locale === 'ru' ? 'Нет цен для оценки' : 'No prices available' }}</span>
          <div v-if="leagueGearMarket" class="coverage">
            <span>{{ t('Оценено') }}</span><strong
              >{{ archivePriced.length }} / {{ indexedGear.length }}</strong
            >
            <time :datetime="leagueGearMarket.time" class="lad-quote-time">{{
              formatLadderSnapshotTime(leagueGearMarket.time)
            }}</time>
            <span v-if="leagueGearMarket.delayed">{{
              locale === 'ru' ? 'Данные запаздывают' : 'Delayed quotes'
            }}</span>
            <span v-else-if="leagueGearMarket.saved">{{
              locale === 'ru' ? 'Сохранённые цены' : 'Saved quotes'
            }}</span>
            <span v-if="archivePriced.some((price) => price.unknownVariant)">{{
              unknownForgeNote
            }}</span>
            <span v-if="leagueGearMarket.capped">{{
              locale === 'ru' ? 'Неполная выборка' : 'Partial market sample'
            }}</span>
          </div>
        </div>
        <div
          v-if="
            build && !viewingArchive && !noMainEquipment && !priced.length && !approximated.length
          "
          class="valuation-empty"
        >
          <strong>{{ locale === 'ru' ? 'Стоимость экипировки' : 'Gear value' }}</strong>
          <span>{{ emptyValuation }}</span>
        </div>
        <div v-else-if="build && !viewingArchive && !noMainEquipment" class="valuations">
          <section
            v-for="card in [
              { key: 'strict', title: 'По точным совпадениям', sum: total, count: priced.length },
              {
                key: 'estimate',
                title: 'С учётом аналогов',
                sum: combined,
                count: priced.length + approximated.length,
              },
            ]"
            :key="card.key"
            class="valuation"
            :class="card.key"
          >
            <header>{{ t(card.title) }}</header>
            <div class="valuation-price">
              <b
                ><small v-if="card.key === 'estimate' && card.count">≈</small
                >{{ card.count ? fmt(card.sum) : '—' }}
                <img
                  v-if="card.count"
                  :src="coinIcon('gloomsilver')"
                  alt="Gloomsilver"
                  title="Gloomsilver" /></b
              ><span v-if="card.count && catalog.exchange?.rivenstone?.rate"
                >{{ fmt(card.sum / catalog.exchange.rivenstone.rate) }}
                <img :src="coinIcon('rivenstone')" alt="Rivenstone" title="Rivenstone"
              /></span>
            </div>
            <div class="coverage">
              <span>{{ t('Оценено') }}</span><strong
                >{{ card.count }} / {{ build.items?.length || 0 }}</strong
              ><progress
                :value="card.count"
                :max="build.items?.length || 1"
                :aria-label="t('Оценено')"
              />
            </div>
          </section>
        </div>
        <div v-if="!buildFallback" class="headline-stats lad-profile-metrics">
          <div class="lad-profile-metric">
            <span>{{ t('Замер DPS по Стражу') }}</span>
            <b>{{ hero.guardian_dps_median != null ? shortDps(hero.guardian_dps_median) : '—' }}</b>
          </div>
          <div
            class="lad-profile-metric lad-profile-metric-sim"
            :title="
              hero.sim_dps != null ? simNote(hero, build ? profileUpdated : undefined) : undefined
            "
          >
            <span>{{ t('Расчётный DPS') }}</span>
            <b>{{ hero.sim_dps != null ? shortDps(hero.sim_dps) : '—' }}</b>
            <div v-if="hero.sim_dps != null" class="lad-profile-chips">
              <small v-if="hero.sim_skill">{{ label(hero.sim_skill) }}</small>
              <small v-if="detailSimContext" class="lad-profile-mismatch">
                {{ detailSimContext }}
              </small>
            </div>
          </div>
        </div>

        <div v-if="hero.sim_dps != null && !buildFallback" class="lad-profile-source">
          <strong>{{ t('Оценка Builder, не замер в бою') }}</strong>
          <span v-if="hero.simSource">Builder {{ hero.simSource.revision }}</span>
          <span v-if="hero.simSource">Patch {{ hero.simSource.patch }}</span>
          <span v-else>{{ t('Версия расчёта неизвестна') }}</span>
          <span v-if="simDpsScaleLabel(hero)">{{ simDpsScaleLabel(hero) }}</span>
          <span
            v-if="
              hero.sim_context?.rupture_level &&
              hero.sim_context.rupture_level !== hero.rupture_level
            "
          >
            {{ locale === 'ru' ? 'Расчёт для RL' : 'Estimate at RL' }}
            {{ hero.sim_context.rupture_level }}
          </span>
          <time v-if="detailSimTime" :datetime="hero.sim_context.profile_updated_at">
            {{ detailSimTime }}
          </time>
        </div>

        <div class="lad-profile-toolbar">
          <div v-if="snapshotDates.length" class="lad-profile-snapshot">
            <label>
              <span>{{ t('Срез профиля') }}</span>
              <select
                :value="profileSnapshotPending ?? snapshotRevision"
                :disabled="profileSnapshotPending !== null"
                :aria-label="t('Срез профиля') + ' (UTC)'"
                @change="selectProfileSnapshot"
              >
                <option value="">
                  {{
                    ladderLeague?.latestArchive
                      ? formatLadderSnapshotTime(ladderLeague.latestArchive.time)
                      : locale === 'ru'
                        ? 'Последний'
                        : 'Latest'
                  }}
                </option>
                <option
                  v-for="entry in snapshotDates"
                  :key="entry.revision"
                  :value="entry.revision"
                >
                  {{ formatLadderSnapshotTime(entry.time) }}
                </option>
              </select>
            </label>
            <span v-if="profileSnapshotError" class="lad-profile-snapshot-alert" role="status">
              {{
                profileSnapshotError === 'missing'
                  ? t('Героя нет в выбранном снимке')
                  : t('Не удалось загрузить историю')
              }}
            </span>
          </div>
          <div v-else-if="viewingArchive" class="lad-profile-archive">
            <span>{{ t('Архивный снимок') }}</span>
            <strong>{{ formatLadderSnapshotTime(index.time) }}</strong>
          </div>
          <div v-if="canShareBuild" class="lad-profile-actions">
            <button class="share-build" @click="copyBuildLink">
              {{ shareFeedback || t('Ссылка на билд') }}
            </button>
            <button v-if="build && !viewingArchive" class="openbuilder" @click="openBuilder">
              {{ t('Открыть в билдере') }} ↗
            </button>
          </div>
        </div>
      </header>
      <section v-if="earlierBuild" class="earlier-build-note">
        <div class="earlier-build-copy" aria-live="polite">
          <div class="earlier-build-meta">
            <span class="earlier-build-tag" :class="{ original: !buildFallback }">
              {{
                buildFallback
                  ? locale === 'ru'
                    ? 'Более ранний билд'
                    : 'Earlier build'
                  : locale === 'ru'
                    ? 'Оригинал'
                    : 'Original capture'
              }}
            </span>
            <time :datetime="buildFallback ? earlierBuild.source.time : index.time">
              {{ formatLadderSnapshotTime(buildFallback ? earlierBuild.source.time : index.time) }}
            </time>
          </div>
          <p>
            {{
              buildFallback
                ? locale === 'ru'
                  ? 'В выбранном снимке почти нет экипировки. Место в рейтинге осталось прежним.'
                  : 'The selected capture has almost no gear. Its rank is unchanged.'
                : locale === 'ru'
                  ? 'Билд в том виде, в каком он сохранён на выбранную дату.'
                  : 'Build as recorded on the selected date.'
            }}
          </p>
        </div>
        <button type="button" class="earlier-build-toggle" @click="toggleEarlierBuild">
          {{
            showEarlierBuild
              ? locale === 'ru'
                ? 'Показать оригинал'
                : 'Show original capture'
              : locale === 'ru'
                ? 'Показать более ранний билд'
                : 'Show earlier build'
          }}
        </button>
      </section>
      <section v-if="build && measured" class="lad-profile-battles">
        <header :title="measured.at ? localTime(measured.at, locale) : undefined">
          <strong>{{ t('Бои со Стражами') }}</strong>
          <span :title="t('Окно статистики боёв')">
            {{
              new Intl.NumberFormat(locale, { style: 'unit', unit: 'day' }).format(
                Math.max(1, Number(measured.window_days) || 1),
              )
            }}
          </span>
        </header>
        <p v-if="measured.guardian_kills === 0 && measured.guardian_losses === 0">
          {{ t('За этот период боёв не было') }}
        </p>
        <dl v-else>
          <div>
            <dt>{{ t('Победы в боях') }}</dt>
            <dd>{{ measured.guardian_kills ?? '—' }}</dd>
          </div>
          <div>
            <dt>{{ t('Поражения в боях') }}</dt>
            <dd>{{ measured.guardian_losses ?? '—' }}</dd>
          </div>
          <div>
            <dt>{{ t('Медианное время победы') }}</dt>
            <dd>
              {{
                measured.guardian_kill_seconds_median != null
                  ? measured.guardian_kill_seconds_median + ' s'
                  : '—'
              }}
            </dd>
          </div>
        </dl>
      </section>

      <template v-if="build || archiveSummary"
        ><div class="equipment-heading">
          <h2>{{ t('Экипировка') }}</h2>
          <button
            v-if="!viewingArchive && !noMainEquipment"
            :aria-pressed="byPrice"
            @click="byPrice = !byPrice"
          >
            {{
              byPrice
                ? locale === 'ru'
                  ? 'По слотам'
                  : 'Show slots'
                : locale === 'ru'
                  ? 'По стоимости ↓'
                  : 'Highest value first ↓'
            }}
          </button>
        </div>
        <p v-if="archiveProfileLoading" class="snapshot-note" role="status">
          {{
            locale === 'ru' ? 'Загружаем полный архивный билд…' : 'Loading the full saved build…'
          }}
        </p>
        <p v-else-if="viewingArchive && buildError" class="snapshot-note" role="status">
          {{
            locale === 'ru'
              ? 'Полный архивный билд недоступен. Ниже данные из рейтинга на эту дату.'
              : 'Full saved build unavailable. Showing ranking data for this date.'
          }}
          <button @click="open(hero)">{{ t('Повторить') }}</button>
        </p>
        <p
          v-else-if="archiveSummary && (!noMainEquipment || hero.archive_state === 'unverified')"
          class="snapshot-note"
        >
          {{
            hero.archive_state === 'unverified'
              ? locale === 'ru'
                ? 'Полная версия не совпала со снимком.'
                : 'The public profile did not match this capture.'
              : t('В этом снимке нет данных о модификаторах предметов.')
          }}
        </p>
        <div class="loadout">
          <div class="equipment-column">
            <div v-if="noMainEquipment" class="lad-empty-equipment">
              <span class="lad-empty-equipment-icon" aria-hidden="true">◇</span>
              <div>
                <strong>{{ t('Основная экипировка не записана') }}</strong>
                <p>
                  {{
                    extraGear.length
                      ? t('Идолы и другие записанные предметы показаны отдельно ниже.')
                      : t('Эта запись не содержит предметов в основных слотах.')
                  }}
                </p>
              </div>
            </div>
            <div v-else-if="!byPrice || archiveSummary" class="paperdoll" :class="{ sparse }">
              <small v-if="sparse" class="snapshot-note"
                >{{ locale === 'ru' ? 'Основные слоты в снимке' : 'Gear slots in snapshot' }} ·
                {{ occupiedSlots.length }} / {{ bodySlots.length }}</small
              >
              <div
                v-for="slot in sparse ? occupiedSlots : bodySlots"
                :key="slot"
                class="gear-cell"
                :style="{ gridArea: sparse ? undefined : slot }"
                :data-slot="slot"
                :data-rarity="equipped(slot)[0]?.item.rarity?.toLowerCase()"
              >
                <small>{{ pretty(slot) }}</small><button
                  v-for="{ item, i } in equipped(slot)"
                  :key="i"
                  :style="frameSize(item)"
                  aria-haspopup="dialog"
                  @mouseenter="gearPreview($event, item, i)"
                  @mouseleave="gearHover.deferClose()"
                  @focus="gearPreview($event, item, i)"
                  @blur="gearHover.close()"
                  @keydown.page-up.prevent="gearHover.page(-1)"
                  @keydown.page-down.prevent="gearHover.page(1)"
                  @click="gearPreview($event, item, i, true)"
                >
                  <ItemArtwork :src="itemIcon(item.base, item.unique || '')" /><span>{{
                    name(item)
                  }}</span
                  ><SlotPrice v-bind="slotPrice(i)" />
                </button>
                <span v-if="!equipped(slot).length">—</span>
              </div>
            </div>
            <div v-else class="accessories gear-ranked">
              <button
                v-for="{ item, i } in gearByPrice"
                :key="i"
                aria-haspopup="dialog"
                @mouseenter="gearPreview($event, item, i)"
                @mouseleave="gearHover.deferClose()"
                @focus="gearPreview($event, item, i)"
                @blur="gearHover.close()"
                @keydown.page-up.prevent="gearHover.page(-1)"
                @keydown.page-down.prevent="gearHover.page(1)"
                @click="gearPreview($event, item, i, true)"
              >
                <ItemArtwork :src="itemIcon(item.base, item.unique || '')" />{{ name(item)
                }}<SlotPrice v-bind="slotPrice(i)" />
              </button>
            </div>
            <div
              v-if="extraGear.length && (noMainEquipment || !byPrice || archiveSummary)"
              class="extra-slots"
            >
              <template v-for="(entries, kind) in accessoryGroups" :key="kind"
                ><section v-if="entries.length">
                  <h3>
                    {{
                      kind === 'Idol'
                        ? t('Идолы')
                        : kind === 'DwarvenRune'
                          ? locale === 'ru'
                            ? 'Дворфийские руны'
                            : 'Dwarven runes'
                          : locale === 'ru'
                            ? 'Другие слоты'
                            : 'Other slots'
                    }}
                    · {{ entries.length }}
                  </h3>
                  <small v-if="kind === 'Idol' && idolPositions && autoPlaced">{{
                    locale === 'ru' ? 'Автораскладка' : 'Auto-arranged'
                  }}</small>
                  <div class="extra-items" :class="{ fossil: kind === 'Idol' && idolPositions }">
                    <template v-if="kind === 'Idol' && idolPositions"
                      ><i
                        v-for="cell in fossilCells"
                        :key="'cell' + cell"
                        aria-hidden="true"
                        :style="{ gridColumn: (cell % 5) + 1, gridRow: Math.floor(cell / 5) + 1 }"
                    /></template>
                    <button
                      v-for="{ item, i } in entries"
                      :key="i"
                      :aria-label="name(item)"
                      :style="kind === 'Idol' ? idolPositions?.[i] : undefined"
                      aria-haspopup="dialog"
                      @mouseenter="gearPreview($event, item, i)"
                      @mouseleave="gearHover.deferClose()"
                      @focus="gearPreview($event, item, i)"
                      @blur="gearHover.close()"
                      @keydown.page-up.prevent="gearHover.page(-1)"
                      @keydown.page-down.prevent="gearHover.page(1)"
                      @click="gearPreview($event, item, i, true)"
                    >
                      <ItemArtwork :src="itemIcon(item.base, item.unique || '')" /><span
                        v-if="kind !== 'Idol'"
                        >{{ name(item) }}</span
                      ><SlotPrice v-bind="slotPrice(i)" />
                    </button>
                  </div></section
              ></template>
            </div>
          </div>
          <aside class="accessories">
            <h3>{{ t('Персонаж') }}</h3>
            <dl class="profile-numbers">
              <dt>{{ t('Уровень') }}</dt>
              <dd>{{ buildHero.level ?? '—' }}</dd>
              <dt>Rupture</dt>
              <dd>{{ buildHero.rupture_level ?? '—' }}</dd>
              <template v-if="!buildFallback">
                <dt>Guardian DPS</dt>
                <dd>
                  {{ hero.guardian_dps_median == null ? '—' : shortDps(hero.guardian_dps_median) }}
                </dd>
                <dt>{{ locale === 'ru' ? 'DPS по боссу · симуляция' : 'Boss DPS · simulated' }}</dt>
                <dd>
                  {{ hero.sim_dps == null ? '—' : shortDps(hero.sim_dps)
                  }}<small v-if="hero.sim_dps != null && hero.sim_skill">
                    · {{ label(hero.sim_skill) }}</small
                  >
                </dd>
              </template>
            </dl>
            <dl v-if="!buildFallback && hero.ehp != null" class="profile-numbers">
              <dt>{{ detailSimContext ? 'EHP ≈ · ' + t('Снимок') : 'EHP ≈' }}</dt>
              <dd>{{ fmt(hero.ehp) }}</dd>
            </dl>
            <details
              v-for="(rows, group) in buildFallback ? {} : hero.sim_stats"
              :key="group"
              class="sim-group"
            >
              <summary>
                {{ group }}<small v-if="group !== 'Defence'"> · {{ label(hero.sim_skill) }}</small>
              </summary>
              <dl class="profile-numbers">
                <template v-for="(value, stat) in rows" :key="stat"
                  ><dt>{{ stat }}</dt>
                  <dd>{{ formatSimStat(stat, value) }}</dd></template
                >
              </dl>
            </details>
            <details class="sim-group">
              <summary>{{ locale === 'ru' ? 'Фласки' : 'Potions' }}</summary>
              <dl v-if="beltPotions.length" class="profile-numbers">
                <template v-for="(p, i) in beltPotions" :key="i"
                  ><dt>{{ i + 1 }}</dt>
                  <dd>{{ p }}</dd></template
                >
              </dl>
              <small v-else>{{
                locale === 'ru'
                  ? 'В профиле нет данных о фласках.'
                  : 'No potion data in this profile.'
              }}</small>
            </details>
            <section v-if="gearBonuses.length">
              <h3>
                {{
                  locale === 'ru'
                    ? 'Бонусы экипировки · явные аффиксы'
                    : 'Gear bonuses · explicit affixes'
                }}
              </h3>
              <small v-if="shownProfileUpdated"
                >{{ locale === 'ru' ? 'Профиль обновлён' : 'Profile updated' }} ·
                {{
                  viewingArchive
                    ? formatLadderSnapshotTime(shownProfileUpdated)
                    : new Date(shownProfileUpdated).toLocaleString(locale, {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })
                }}</small
              >
              <dl class="profile-numbers">
                <template v-for="bonus in gearBonuses" :key="bonus.label"
                  ><dt>{{ bonus.label }}</dt>
                  <dd :data-stat="bonus.kind">
                    {{ bonus.value > 0 ? '+' : '' }}{{ fmt(bonus.value) }}{{ bonus.unit }}
                  </dd></template
                >
              </dl>
            </section>
            <section v-if="skillDamage.length" class="damage">
              <h3 class="snapshot-damage-heading">
                {{ t('Урон по умениям') }} ·
                <span
                  class="snapshot-damage-help"
                  tabindex="0"
                  aria-describedby="ladder-profile-damage-help"
                  @mouseenter="snapshotHelpDismissed = false"
                  @focus="snapshotHelpDismissed = false"
                  @keydown.esc.stop="snapshotHelpDismissed = true"
                >
                  {{ t('Данные профиля') }}
                  <span
                    id="ladder-profile-damage-help"
                    role="tooltip"
                    class="snapshot-damage-tip"
                    :class="{ dismissed: snapshotHelpDismissed }"
                  >
                    {{
                      t(
                        'Значения урона по умениям из сохранённого игрового профиля. Это не симуляция Builder и не замер DPS по стражу.',
                      )
                    }}
                  </span>
                </span>
              </h3>
              <div v-for="[id, value] in skillDamage" :key="id" class="skill-row">
                <i :style="icon('gem', id)" aria-hidden="true"></i><span>{{ readable(id) }}</span>
                <meter
                  min="0"
                  :max="skillDamage[0][1]"
                  :value="value"
                  :aria-label="readable(id)"
                ></meter>
                <b :title="value.toLocaleString(locale)">{{ amount(value) }}</b>
              </div>
            </section>
            <LadderDamageMix
              v-if="simulatedSkills.length"
              :rows="simulatedSkills"
              :name-for="label"
              :art-for="(id) => icon('gem', id)"
            />
          </aside>
        </div>
        <h2>
          {{ t('Навыки') }} <small>{{ skillRows.length }}</small>
        </h2>
        <p v-if="archiveSummary && !skillRows.length">{{ t('В снимке нет данных об умениях.') }}</p>
        <div class="skill-grid">
          <section
            v-for="s in skillRows"
            :key="s.skill"
            class="skill-card"
            :class="{ primary: s.skill === buildMainSkill }"
          >
            <small v-if="s.skill === buildMainSkill" class="main-label">{{
              locale === 'ru' ? 'Основное умение' : 'Main skill'
            }}</small>
            <div class="skill-heading">
              <i v-if="icon('gem', s.skill)" :style="icon('gem', s.skill)"></i
              ><button
                v-if="wiki('active', s.skill)"
                class="wiki-link"
                @click="emit('wiki', wiki('active', s.skill))"
              >
                {{ label(s.skill) }} ↗</button
              ><b v-else>{{ label(s.skill) }}</b
              ><small v-if="build?.gem_levels?.[s.skill]"
                >{{ t('Уровень') }} {{ build.gem_levels[s.skill] }}</small
              >
            </div>
            <div class="supports">
              <span
                v-for="(id, j) in (s.supports || []).filter(
                  (x) => x && x !== 'hidden' && x !== 'None',
                )"
                :key="j"
                ><img
                  v-if="itemIcon('support_' + id)"
                  :title="label(id)"
                  :src="itemIcon('support_' + id)"
                  alt=""
                /><button
                  v-if="wiki('support', id)"
                  class="wiki-link"
                  @click="emit('wiki', wiki('support', id))"
                >
                  {{ label(id) }}</button
                ><template v-else>{{ label(id) }}</template></span
              >
            </div>
            <div
              v-if="s.conduit_link && !['hidden', 'None'].includes(s.conduit_link)"
              class="conduit"
            >
              <span>{{ t('Вызывает') }}</span><i
                v-if="icon('gem', s.conduit_link)"
                :style="icon('gem', s.conduit_link)"
              ></i
              ><button
                v-if="wiki('active', s.conduit_link)"
                class="wiki-link"
                @click="emit('wiki', wiki('active', s.conduit_link))"
              >
                {{ label(s.conduit_link) }} ↗</button
              ><template v-else>{{ label(s.conduit_link) }}</template>
            </div>
          </section>
        </div>
        <section v-if="archiveSummary && hero.keys?.length" class="snapshot-note">
          <h2>{{ locale === 'ru' ? 'Ключевые пассивки' : 'Keystones' }}</h2>
          <ul>
            <li v-for="id in hero.keys" :key="id">{{ pretty(id) }}</li>
          </ul>
        </section>
        <details
          v-if="viewingArchive && build && !profileArchiveTree && build.passive_nodes?.length"
          class="sim-group"
        >
          <summary>
            {{ locale === 'ru' ? 'Сохранённые пассивки' : 'Saved passive allocations' }} ·
            {{ build.passive_nodes.length }}
          </summary>
          <p>
            {{
              locale === 'ru'
                ? 'Точная схема дерева недоступна: показаны сохранённые узлы, а не современная карта.'
                : 'Exact tree layout is unavailable. These are the saved nodes, not a current tree.'
            }}
          </p>
          <ul>
            <li v-for="id in build.passive_nodes" :key="id">{{ pretty(id) }}</li>
          </ul>
          <template v-if="build.ascendancy?.nodes?.length">
            <h3>{{ locale === 'ru' ? 'Восхождение' : 'Ascendancy' }}</h3>
            <ul>
              <li v-for="id in build.ascendancy.nodes" :key="id">{{ pretty(id) }}</li>
            </ul>
          </template>
        </details>
        <CharacterTree
          v-if="build && (!viewingArchive || profileArchiveTree)"
          :key="treeViewKey"
          :hero-class="buildHero.class"
          :saved-on-build="profileSavedOnBuild"
          :archived-tree="profileArchiveTree"
          :icon="icon"
          :build="build"
        /> </template
    ></template>
    <p v-if="sharedFailure" role="status">
      {{
        t(sharedFailure === 'archive' ? 'Архив по ссылке недоступен' : 'Билд по ссылке недоступен')
      }}
      <button v-if="sharedTarget" @click="openSharedLadder(sharedTarget)">
        {{ t('Повторить') }}
      </button>
    </p>
    <p v-else-if="missingSharedBuild">{{ t('Персонаж отсутствует в текущем ладдере') }}</p>
    <p v-if="hero ? buildError && !viewingArchive : indexError">
      {{ t(hero ? 'Не удалось загрузить билд' : 'Не удалось загрузить рейтинг') }}
      <button @click="hero ? open(hero) : load()">{{ t('Повторить') }}</button>
    </p>
    <p v-else-if="hero && missingSnapshot && !viewingArchive">
      {{ t('Снимок билда отсутствует') }}
    </p>
    <PageLoading v-else-if="!sharedFailure && (!index || (hero && !build && !viewingArchive))" />
    <LadderTooltip ref="gearHover" hoverable />
    <LadderTooltip ref="gearTip" modal @market="emit('market', $event)" />
  </article>
</template>
<style scoped>
.earlier-build-note {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px 14px;
  min-width: 0;
  padding: 8px 12px;
  margin: 0 0 12px;
  border: 1px solid #39515c;
  border-radius: 8px;
  background: #20313b;
}
.earlier-build-copy {
  flex: 1 1 235px;
  min-width: 0;
}
.earlier-build-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 8px;
}
.earlier-build-tag {
  padding: 2px 6px;
  border-radius: 4px;
  background: #3a3225;
  color: #e8c996;
  font-size: 0.78rem;
  font-weight: 650;
}
.earlier-build-tag.original {
  background: #26443f;
  color: #a6e2cb;
}
.earlier-build-meta time {
  color: #d3e2e8;
  font-size: 0.83rem;
  font-variant-numeric: tabular-nums;
}
.earlier-build-copy p {
  margin: 4px 0 0;
  color: #b6c8cf;
  font-size: 0.82rem;
}
.earlier-build-toggle {
  max-width: 100%;
  white-space: normal;
}
.earlier-build-toggle:focus-visible {
  outline: 2px solid #a6e2cb;
  outline-offset: 2px;
}
.lad-wayback {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--muted, #adc0cb);
  font-size: 0.8rem;
}
.lad-league-summary {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(150px, 100%), 1fr));
  gap: 1px;
  margin: 0 0 12px;
  overflow: hidden;
  border: 1px solid #344957;
  border-radius: 8px;
  background: #344957;
}
.lad-league-summary > div {
  padding: 9px 12px;
  background: #20313b;
}
.lad-league-summary dt,
.lad-league-summary small {
  color: #b6c8cf;
}
.lad-league-summary dd {
  margin: 3px 0;
  color: #e8c996;
  font-size: 1.15em;
  font-weight: 700;
}
.summary-profile {
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.summary-profile:hover,
.summary-profile:focus-visible {
  color: #a7e4ca;
}
.summary-profile span {
  font-size: 0.8em;
}
.sim-group {
  border-top: 1px solid #344957;
  padding: 8px 0;
}
.sim-group summary {
  cursor: pointer;
  color: #e8c996;
}
.sim-group summary small {
  color: #b6c8cf;
}

.wiki-link {
  background: transparent;
  border: 0;
  color: #a6e2cb;
  text-align: left;
  padding: 2px;
  cursor: pointer;
}
.wiki-link:hover,
.wiki-link:focus-visible {
  text-decoration: underline;
}
.share-build {
  margin-inline-start: 0.45rem;
}
.character-head {
  margin-top: 8px;
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  background: #20313b;
  border: 1px solid #39515c;
  padding: 16px;
  border-radius: 8px;
}
.character-identity {
  display: grid;
  grid-template-columns: 48px minmax(0, 1fr);
  align-items: center;
  gap: 12px;
  max-width: 100%;
  min-width: 0;
  overflow-wrap: anywhere;
}
.character-identity i {
  width: 48px;
  height: 48px;
}
.character-head h1 {
  margin: 2px 0;
}
.headline-stats {
  margin-left: auto;
  display: flex;
  gap: 16px;
}
.headline-stats b {
  display: block;
  color: #a6e2cb;
}
.equipment-slots {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-bottom: 12px;
}
.equipment-slots button {
  display: grid;
  justify-items: center;
  gap: 4px;
  min-width: 62px;
  background: #202e39;
}
.equipment-slots img {
  width: 34px;
  height: 34px;
  object-fit: contain;
}
.main-label {
  color: #97dec3;
}
.value-coin {
  width: 15px;
  height: 15px;
  vertical-align: middle;
}
.gear-estimate small {
  display: block;
  color: #9daab9;
  font-size: 11px;
}
.ladder {
  grid-column: 1/-1;
  overflow: auto;
  padding: clamp(12px, 1.5vw, 20px);
  background: #19242e;
  color: #e1eaf2;
}
.ladder h1 {
  font-size: 25px;
}
.ladder h2 {
  margin: 18px 0 7px;
  font-size: 17px;
}
.ladder small,
.ladder p {
  color: #adbdcc;
}
.ladder p {
  margin: 6px 0;
}
.ladder input,
.ladder button {
  border-radius: 5px;
  background: #283949;
  padding: 5px 10px;
  color: #cbe4eb;
}
.ladder input {
  margin: 8px;
  width: 230px;
}
.ladder table {
  width: 100%;
  border-collapse: collapse;
}
.ladder td,
.ladder th {
  padding: 6px 10px;
  border-bottom: 1px solid #364552;
  text-align: left;
}
.ladder tbody tr:nth-child(odd),
.ladder details {
  background: #222f3a;
}
.ladder nav,
.total,
summary {
  display: flex;
  align-items: center;
  gap: 12px;
}
.ladder nav {
  justify-content: center;
  padding: 10px;
}
.total {
  background: #253d43;
  padding: 14px;
  border-radius: 7px;
}
.total img {
  width: 18px;
  vertical-align: middle;
}
.ladder details {
  border-bottom: 1px solid #364552;
  padding: 6px 12px;
}
.ladder summary {
  cursor: pointer;
  min-height: 32px;
}
.ladder summary img {
  width: 27px;
  height: 27px;
  object-fit: contain;
}
.ladder summary span {
  flex: 1;
}
.ladder summary small {
  margin-left: 8px;
}
.ladder .implicit {
  color: #97c3ea;
}
.total b {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.openbuilder {
  margin: 4px 0 12px;
}
.ladder .total {
  flex-wrap: wrap;
  row-gap: 4px;
}
.ladder .total b,
.ladder .gearprice {
  display: inline-flex;
  align-items: center;
  flex-wrap: nowrap;
  white-space: nowrap;
  gap: 5px;
  font-variant-numeric: tabular-nums;
}
.ladder .gearprice img,
.ladder .total b img {
  display: inline-block;
  width: 18px;
  height: 18px;
  object-fit: contain;
  flex: none;
}
@media (max-width: 760px) {
  .ladder {
    padding: 12px;
  }
  .ladder th,
  .ladder td {
    padding: 4px;
  }
  .ladder summary {
    flex-wrap: wrap;
  }
  .ladder summary span {
    min-width: 110px;
  }
}
.ladder button:focus-visible {
  outline: 2px solid #76cbb7;
}
.ladder button:disabled {
  opacity: 0.5;
}
.comparables {
  margin: 12px 0;
  padding: 10px;
  background: #192630;
  border-radius: 6px;
}
.comparables h3 {
  color: #bef0d9;
}
.comparables p b {
  color: #d5e9e1;
}
.meta-extra,
.battle-stats {
  padding: 10px 14px;
  border: 1px solid #354956;
  border-radius: 6px;
  margin: 10px 0;
  background: #1b2b36;
}
.meta-extra summary {
  cursor: pointer;
}
.meta-grid {
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  margin-top: 8px;
}
.metrics button[aria-pressed='true'] {
  background: #32534e;
}
.paperdoll.sparse {
  grid-template-areas: none;
  grid-template-columns: repeat(auto-fit, minmax(min(125px, 100%), 1fr));
  align-content: start;
  align-self: start;
  padding: 12px;
}
.snapshot-note {
  grid-column: 1/-1;
  color: #a6bbc5;
}
.skill-row {
  display: grid;
  grid-template-columns: 22px minmax(0, 1fr) auto;
  gap: 2px 6px;
  align-items: center;
  margin: 6px 0;
}
.skill-row i {
  width: 22px;
  height: 22px;
  grid-row: span 2;
}
.skill-row meter {
  width: 100%;
  height: 6px;
  grid-row: 2;
  grid-column: 2/-1;
}
.skill-row b {
  color: #a8e0cd;
}
.equipment-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 10px 0;
}
.gear-ranked {
  align-self: start;
}
.gear-ranked .slot-price {
  margin-left: auto;
}
</style>

<style scoped>
.lad-wayback {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--muted, #adc0cb);
  font-size: 0.8rem;
}
.snapshot-damage-heading {
  position: relative;
}
.snapshot-damage-help {
  cursor: help;
  text-decoration: underline dotted;
  text-underline-offset: 3px;
}
.snapshot-damage-help:focus-visible {
  outline: 1px solid #a6e2cb;
  outline-offset: 3px;
}
.snapshot-damage-tip {
  position: absolute;
  z-index: 3;
  inset-block-end: 100%;
  inset-inline-end: 0;
  visibility: hidden;
  box-sizing: border-box;
  width: min(100%, 19rem);
  border: 1px solid #48616e;
  border-radius: 6px;
  padding: 8px 10px;
  background: #16232c;
  box-shadow: 0 4px 12px #0007;
  color: #dce5eb;
  font-size: 0.8rem;
  font-weight: normal;
  line-height: 1.4;
  text-align: start;
}
.snapshot-damage-help:is(:hover, :focus) .snapshot-damage-tip:not(.dismissed) {
  visibility: visible;
}
.sim-group {
  border-top: 1px solid #344957;
  padding: 8px 0;
}
.sim-group summary {
  cursor: pointer;
  color: #e8c996;
}
.sim-group summary small {
  color: #b6c8cf;
}

.ladder .lad-meta {
  margin: 12px 0;
  border: 1px solid #354955;
  border-radius: 8px;
  background: #202d38;
}
.metrics {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(165px, 1fr));
  gap: 12px;
  padding: 8px 0;
}
.metrics h3 {
  font-size: 12px;
  color: #afd6ca;
  margin: 0 0 6px;
}
.metrics button {
  display: flex;
  align-items: center;
  width: 100%;
  gap: 4px;
  padding: 4px;
  background: transparent;
  text-align: left;
}
.metrics button span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
}
.metrics button b {
  color: #e9cc92;
  font-size: 11px;
}
.metrics img,
.metrics i,
.sprite,
.class-tabs i {
  display: inline-block;
  width: 20px;
  height: 20px;
  flex: none;
  vertical-align: middle;
  margin-right: 4px;
}
.class-tabs,
.lad-filters {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  margin: 8px 0;
}
.class-tabs [aria-pressed='true'] {
  background: #36594f;
  color: #dbffef;
}
.lad-filters input,
.lad-filters select {
  margin: 0;
  width: 150px;
  color: #dbe8f0;
  background: #23333f;
  border: 1px solid #415260;
  border-radius: 5px;
  padding: 6px;
}
.metrics button:hover {
  background: #334750;
}
.paperdoll.sparse {
  grid-template-areas: none;
  grid-template-columns: repeat(auto-fit, minmax(min(125px, 100%), 1fr));
  align-content: start;
  align-self: start;
  padding: 12px;
}
.snapshot-note {
  grid-column: 1/-1;
  color: #a6bbc5;
}
.skill-row {
  display: grid;
  grid-template-columns: 22px minmax(0, 1fr) auto;
  gap: 2px 6px;
  align-items: center;
  margin: 6px 0;
}
.skill-row i {
  width: 22px;
  height: 22px;
  grid-row: span 2;
}
.skill-row meter {
  width: 100%;
  height: 6px;
  grid-row: 2;
  grid-column: 2/-1;
}
.skill-row b {
  color: #a8e0cd;
}
.equipment-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 10px 0;
}
.gear-ranked {
  align-self: start;
}
.gear-ranked .slot-price {
  margin-left: auto;
}
</style>

<style scoped>
.lad-wayback {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--muted, #adc0cb);
  font-size: 0.8rem;
}
.sim-group {
  border-top: 1px solid #344957;
  padding: 8px 0;
}
.sim-group summary {
  cursor: pointer;
  color: #e8c996;
}
.sim-group summary small {
  color: #b6c8cf;
}

.valuation-empty {
  display: grid;
  gap: 4px;
  padding-inline-start: 12px;
  border-inline-start: 1px solid #40525c;
  color: #b2c0cb;
}
.valuations {
  display: flex;
  flex: 1 1 270px;
  gap: clamp(10px, 2vw, 24px);
  flex-wrap: wrap;
}
.valuation {
  --tone: #a6c2d0;
  flex: 1 1 120px;
  border-inline-start: 1px solid #40525c;
  padding-inline-start: 12px;
}
.valuation.estimate {
  --tone: #9ed7bb;
}
.valuation header {
  color: var(--tone);
  font-size: 13px;
  font-weight: 600;
}
.valuation-price {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 12px;
  margin: 5px 0 9px;
  font-variant-numeric: tabular-nums;
}
.valuation-price b,
.valuation-price span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}
.valuation-price b {
  font-size: 19px;
  line-height: 1.2;
  color: #f2f4f7;
}
.valuation-price b small {
  font-size: 15px;
  color: var(--tone);
}
.valuation-price span {
  color: #e0c993;
  font-size: 14px;
}
.valuation-price img {
  width: 19px;
  height: 19px;
  object-fit: contain;
}
.coverage {
  display: flex;
  align-items: center;
  gap: 6px;
  color: #b2c0cb;
  font-size: 11px;
}
.coverage strong {
  font-variant-numeric: tabular-nums;
}
.coverage progress {
  margin-left: auto;
  border: 0;
  width: 34%;
  height: 4px;
  border-radius: 3px;
  overflow: hidden;
}
.coverage progress::-webkit-progress-bar {
  background: #131d23;
}
.coverage progress::-webkit-progress-value {
  background: var(--tone);
}
.paperdoll.sparse {
  grid-template-areas: none;
  grid-template-columns: repeat(auto-fit, minmax(min(125px, 100%), 1fr));
  align-content: start;
  align-self: start;
  padding: 12px;
}
.snapshot-note {
  grid-column: 1/-1;
  color: #a6bbc5;
}
.skill-row {
  display: grid;
  grid-template-columns: 22px minmax(0, 1fr) auto;
  gap: 2px 6px;
  align-items: center;
  margin: 6px 0;
}
.skill-row i {
  width: 22px;
  height: 22px;
  grid-row: span 2;
}
.skill-row meter {
  width: 100%;
  height: 6px;
  grid-row: 2;
  grid-column: 2/-1;
}
.skill-row b {
  color: #a8e0cd;
}
.equipment-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 10px 0;
}
.gear-ranked {
  align-self: start;
}
.gear-ranked .slot-price {
  margin-left: auto;
}
</style>

<style scoped>
.lad-wayback {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--muted, #adc0cb);
  font-size: 0.8rem;
}
.sim-group {
  border-top: 1px solid #344957;
  padding: 8px 0;
}
.sim-group summary {
  cursor: pointer;
  color: #e8c996;
}
.sim-group summary small {
  color: #b6c8cf;
}

.sim-cell {
  color: #a9dbc6;
  font-variant-numeric: tabular-nums;
}
.sim-cell small {
  display: block;
  margin: 2px 0 0;
}
.ladder .sim-sort {
  color: #b6e5cf;
  padding: 3px 6px;
}
.skill-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(295px, 100%), 1fr));
  gap: 8px;
  margin: 8px 0 14px;
}
.skill-card {
  border: 1px solid #354854;
  background: #202d37;
  border-radius: 7px;
  padding: 10px 12px;
}
.skill-card.primary {
  border-color: #587e71;
}
.skill-heading,
.conduit,
.supports,
.supports span {
  display: flex;
  align-items: center;
  gap: 6px;
}
.skill-heading b {
  color: #e1edf4;
}
.skill-heading small {
  margin-left: auto;
  color: #b5c8d5;
}
.skill-heading i,
.conduit i {
  width: 28px;
  height: 28px;
  flex: none;
  border-radius: 4px;
}
.supports {
  flex-wrap: wrap;
  margin-top: 6px;
  gap: 4px;
}
.supports span {
  padding: 2px 6px 2px 3px;
  color: #c6d3df;
  background: #293846;
  border-radius: 4px;
  font-size: 12px;
}
.supports .wiki-link {
  background: transparent;
  padding: 2px;
}
.supports img,
.conduit i {
  width: 18px;
  height: 18px;
  object-fit: contain;
}
.conduit {
  border-top: 1px solid #374855;
  margin-top: 7px;
  padding-top: 6px;
  color: #addfc7;
  font-size: 12px;
}
.conduit span {
  color: #a6b7c5;
}
.paperdoll.sparse {
  grid-template-areas: none;
  grid-template-columns: repeat(auto-fit, minmax(min(125px, 100%), 1fr));
  align-content: start;
  align-self: start;
  padding: 12px;
}
.snapshot-note {
  grid-column: 1/-1;
  color: #a6bbc5;
}
.skill-row {
  display: grid;
  grid-template-columns: 22px minmax(0, 1fr) auto;
  gap: 2px 6px;
  align-items: center;
  margin: 6px 0;
}
.skill-row i {
  width: 22px;
  height: 22px;
  grid-row: span 2;
}
.skill-row meter {
  width: 100%;
  height: 6px;
  grid-row: 2;
  grid-column: 2/-1;
}
.skill-row b {
  color: #a8e0cd;
}
.equipment-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 10px 0;
}
.gear-ranked {
  align-self: start;
}
.gear-ranked .slot-price {
  margin-left: auto;
}
</style>

<style scoped>
.lad-wayback {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--muted, #adc0cb);
  font-size: 0.8rem;
}
.sim-group {
  border-top: 1px solid #344957;
  padding: 8px 0;
}
.sim-group summary {
  cursor: pointer;
  color: #e8c996;
}
.sim-group summary small {
  color: #b6c8cf;
}

.loadout {
  display: grid;
  align-items: start;
  grid-template-columns: minmax(0, 2fr) minmax(190px, 1fr);
  gap: 12px;
  margin: 12px 0 20px;
}
.paperdoll {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  grid-template-areas: 'MainHand Helm OffHand' 'MainHand Chest OffHand' 'Ring1 Amulet Ring2' 'Gloves Belt Boots';
  gap: 5px;
}
.gear-cell,
.accessories {
  border: 1px solid #364a56;
  border-radius: 6px;
  background: #1b2933;
  padding: 8px;
}
.gear-cell {
  display: grid;
  align-content: center;
  text-align: center;
}
.gear-cell small {
  color: #a6bbc5;
}
.gear-cell button {
  display: grid;
  justify-items: center;
  gap: 3px;
  background: transparent;
  color: #ebce9e;
}
.paperdoll {
  --cell-unit: clamp(20px, 2.4cqw, 30px);
  align-items: center;
  gap: 4px;
  padding: 6px 4px;
  background: #182630;
  border: 1px solid #334550;
  border-radius: 8px;
}
.paperdoll .gear-cell {
  background: transparent;
  border: 0;
  padding: 2px;
  align-self: center;
}
.gear-cell button > img {
  width: min(100%, calc(var(--cells-wide, 1) * var(--cell-unit)));
  height: auto;
  aspect-ratio: var(--cells-wide, 1) / var(--cells-tall, 1);
  object-fit: contain;
}
.gear-cell {
  min-width: 0;
}
.gear-cell button {
  width: 100%;
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
  max-width: 100%;
  overflow-wrap: anywhere;
}
.profile-numbers {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 6px;
  margin: 6px 0 16px;
}
.profile-numbers dd {
  margin: 0;
  color: #a6e2cb;
  text-align: right;
}
.profile-numbers dd[data-stat='Armour'] {
  color: #dfc59e;
}
.profile-numbers dd:is([data-stat='Str'], [data-stat='Life'], [data-stat='LifeRegen']) {
  color: #f4a8a0;
}
.profile-numbers dd:is([data-stat='Dex'], [data-stat='Poison']) {
  color: #addb93;
}
.profile-numbers dd:is([data-stat='Int'], [data-stat='Mana']) {
  color: #a7bfff;
}
.profile-numbers dd:is([data-stat='Cold'], [data-stat='EnergyShield']) {
  color: #9edff3;
}
.profile-numbers dd[data-stat='Fire'] {
  color: #ffb27b;
}
.profile-numbers dd[data-stat='Lightning'] {
  color: #ecd377;
}
.profile-numbers dd[data-stat='Elemental'] {
  color: #d5b9ee;
}
.accessories button {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 8px;
  text-align: left;
  background: transparent;
  border-bottom: 1px solid #344650;
  padding: 4px;
}
.accessories img {
  width: 27px;
  height: 27px;
  object-fit: contain;
}
.affix-panel {
  padding: 8px 12px;
  border-left: 2px solid #8aaca7;
  background: #192731;
  margin: 8px 0;
}
.comparables > summary {
  cursor: pointer;
  color: #a7decb;
}
.loadout button:hover {
  background: #29413e;
}
@media (max-width: 720px) {
  .loadout {
    grid-template-columns: 1fr;
  }
}
.build-browser {
  display: grid;
  grid-template-columns: clamp(200px, 21%, 250px) minmax(0, 1fr);
  gap: 14px;
  align-items: start;
}
.build-results {
  min-width: 0;
  overflow-x: auto;
}
.build-results > p {
  margin-top: 0;
}
.filter-toggle {
  display: none;
}
@media (max-width: 940px) {
  .filter-toggle {
    display: block;
    text-align: left;
  }
  .build-browser:not(.filters-open) #ladder-pick-filters {
    display: none;
  }
  .build-browser {
    grid-template-columns: 1fr;
  }
}
.gear-cell[data-rarity='unique'] {
  --ink: #ffac78;
  --icon-edge: #665344;
}
.gear-cell[data-rarity='rare'] {
  --ink: #ebcf99;
  --icon-edge: #5b5545;
}
.gear-cell[data-rarity='magic'] {
  --ink: #b8c2f0;
  --icon-edge: #4b5168;
}
.paperdoll .gear-cell button {
  justify-self: center;
  width: min(100%, 166px);
  gap: 1px;
  padding: 4px;
  border: 1px solid var(--icon-edge, #394754);
  border-radius: 4px;
  background: #202c36;
}
.paperdoll .gear-cell button:hover {
  background: #2a3841;
}
.gear-cell button > span {
  width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  line-height: 1.25;
  color: var(--ink, #c7d4da);
}
.build-results {
  border: 1px solid #354752;
  border-radius: 8px;
  background: #182630;
}
.build-results > p {
  padding: 10px 12px;
  margin: 0;
}
.hero-name {
  display: block;
  margin-top: 2px;
  overflow-wrap: anywhere;
  color: #b9c9d2;
}
.character-label {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  white-space: nowrap;
}
.character-label .sprite {
  flex: none;
}
.build-results th {
  padding: 0;
  background: #293b47;
}
.build-results .sim-sort {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  height: 100%;
  padding: 10px 6px;
  border-radius: 0;
  background: transparent;
  white-space: nowrap;
  color: #c2d0d5;
}
.build-results th[aria-sort='ascending'],
.build-results th[aria-sort='descending'] {
  box-shadow: inset 0 -2px #87ceba;
  background: #304b50;
}
.build-results th + th {
  border-left: 1px solid #364a55;
}
.build-results td {
  padding: 8px 6px;
}
.build-results .class-rank-sort,
.build-results .class-rank {
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.build-results .class-rank-sort {
  justify-content: center;
  padding-inline: 5px;
  white-space: normal;
  min-width: 6ch;
}
.name-availability {
  color: #b9c9d2;
  min-width: 0;
  white-space: normal;
}
.lad-meta > summary::after,
.meta-extra > summary::after {
  content: '';
  width: 8px;
  height: 8px;
  flex: none;
  margin: 0 6px 0 auto;
  border-right: 2px solid #a6d7cd;
  border-bottom: 2px solid #a6d7cd;
  transform: rotate(-45deg);
}
.lad-meta[open] > summary::after,
.meta-extra[open] > summary::after {
  transform: rotate(45deg);
}
.class-portraits {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 112px), 1fr));
  gap: 6px;
  padding: 4px 0 8px;
}
@media (min-width: 580px) and (max-width: 940px) {
  .class-portraits {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
.ladder .class-portraits button {
  display: grid;
  grid-template-columns: 36px 1fr;
  grid-template-rows: auto auto;
  text-align: left;
  align-items: center;
  column-gap: 7px;
  padding: 8px;
  background: #1a2934;
  border: 1px solid #374b58;
}
.class-portraits i {
  grid-row: span 2;
  width: 36px;
  height: 36px;
}
.class-portraits strong {
  font-size: 12px;
}
.ladder .class-portraits button[aria-pressed='true'] {
  border-color: #89d5bf;
  background: #29433f;
}
.ladder .result-tools {
  padding: 9px 12px;
  margin: 0;
  gap: 8px;
  align-items: center;
  border-bottom: 1px solid #354752;
  background: #1e303c;
}
.result-tools input {
  margin-left: auto;
  background: #13212c;
  border: 1px solid #385160;
}
.result-tools strong small {
  padding-left: 4px;
  color: #a6d7cd;
}
.lad-intro {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  flex-wrap: wrap;
  padding: 6px 0 12px;
}
.lad-intro > div,
.lad-intro dl {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
}
.lad-intro h1 {
  margin: 0;
}
.lad-intro > div > span {
  padding: 3px 7px;
  border-radius: 4px;
  background: #233e41;
  color: #acdece;
}
.lad-intro .lad-data-strip {
  flex-wrap: wrap;
  gap: 5px 16px;
  padding: 7px 10px;
  background: #1c2b35;
  border: 1px solid #334956;
  border-radius: 6px;
}
.lad-data-strip > div {
  display: flex;
  align-items: baseline;
  gap: 5px;
  min-width: 0;
}
.lad-saved-rankings-note {
  margin: 4px 0 0;
  color: #f0cd94;
}
.lad-data-strip dt {
  font-size: 11px;
  color: #aabdc9;
}
.lad-data-strip dd {
  margin: 0;
  color: #e2edf0;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.ladder .battle-stats {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  column-gap: 8px;
  row-gap: 2px;
  padding: 5px 0;
  margin: 0;
  border: 0;
  background: transparent;
}
.ladder .battle-stats p {
  margin: 0;
}
.character-head {
  flex-wrap: wrap;
}
.character-head .openbuilder {
  margin: 0;
}
.gear-cell button > img {
  object-fit: scale-down;
}
@container (min-width:820px) {
  .paperdoll {
    grid-template-columns: repeat(5, minmax(0, 170px));
    justify-content: center;
    grid-template-areas: 'MainHand . Helm Amulet OffHand' 'MainHand Ring1 Chest Ring2 OffHand' 'Gloves Gloves Belt Boots Boots';
  }
}
.loadout {
  container-type: inline-size;
}
.paperdoll.sparse {
  grid-template-areas: none;
  grid-template-columns: repeat(auto-fit, minmax(min(125px, 100%), 1fr));
  align-content: start;
  align-self: start;
  padding: 12px;
}
.snapshot-note {
  grid-column: 1/-1;
  color: #a6bbc5;
}
.skill-row {
  display: grid;
  grid-template-columns: 22px minmax(0, 1fr) auto;
  gap: 2px 6px;
  align-items: center;
  margin: 6px 0;
}
.skill-row i {
  width: 22px;
  height: 22px;
  grid-row: span 2;
}
.skill-row meter {
  width: 100%;
  height: 6px;
  grid-row: 2;
  grid-column: 2/-1;
}
.skill-row b {
  color: #a8e0cd;
}
.equipment-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 10px 0;
}
.gear-ranked {
  align-self: start;
}
.gear-ranked .slot-price {
  margin-left: auto;
}
.skill-grid {
  grid-template-columns: minmax(0, 1fr);
}
.skill-card {
  display: grid;
  grid-template-columns: minmax(0, max-content) minmax(0, 1fr);
  align-items: center;
  gap: 4px 16px;
  padding: 8px 12px;
}
.skill-card .main-label {
  grid-column: 1/-1;
}
.skill-card .supports {
  margin: 0;
  gap: 5px 6px;
}
.skill-card .supports > span {
  gap: 4px;
  padding: 2px 6px 2px 3px;
  background: #273944;
  border: 1px solid #354952;
  border-radius: 5px;
}
.skill-card .supports img {
  width: 19px;
  height: 19px;
  border: 1px solid #66563f;
  border-radius: 50%;
  background: #172129;
}
.skill-card .conduit {
  grid-column: 1/-1;
}
@media (max-width: 680px) {
  .skill-card {
    grid-template-columns: minmax(0, 1fr);
  }
  .skill-card .supports {
    margin-top: 4px;
  }
}

.sim-group > summary {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  list-style: none;
}
.sim-group > summary::-webkit-details-marker {
  display: none;
}
.sim-group > summary::after {
  content: '';
  width: 0.48rem;
  height: 0.48rem;
  margin-inline: auto 0.45rem;
  border-right: 2px solid currentColor;
  border-bottom: 2px solid currentColor;
  transform: rotate(-45deg);
}
.sim-group[open] > summary::after {
  transform: rotate(45deg);
}
.sim-group > summary:is(:hover, :focus-visible) {
  background: #2a404b;
}
.gear-amount {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}
.build-search-controls {
  display: grid;
  gap: 8px;
  padding: 10px 0 12px;
  margin-bottom: 10px;
  border-bottom: 1px solid #354955;
}
.stat-limits summary {
  cursor: pointer;
  padding: 4px 0;
}
.stat-limits[open] .ehp-filter {
  margin-top: 6px;
}
.build-search-controls .ehp-filter {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 8ch;
  align-items: center;
  gap: 8px;
  margin: 0;
}
.build-search-controls input {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  height: 32px;
  margin: 0;
  padding: 4px 8px;
  background: #12202a;
  border: 1px solid #405662;
  border-radius: 4px;
  color: inherit;
  font: inherit;
}
@container (max-width: 490px) {
  .paperdoll:not(.sparse) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-areas: 'MainHand OffHand' 'Helm Chest' 'Ring1 Ring2' 'Amulet Belt' 'Gloves Boots';
  }
}
.equipment-column {
  min-width: 0;
}
.extra-slots {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: flex-start;
  margin-top: 10px;
}
.extra-slots section {
  min-width: 0;
  max-width: 100%;
  padding: 10px;
  border: 1px solid #334550;
  border-radius: 6px;
  background: #182630;
}
.extra-slots h3 {
  margin: 0 0 6px;
}
.extra-slots small {
  color: #a6bbc5;
}
.extra-items {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.extra-items button {
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 3px;
  padding: 4px;
  min-width: 0;
  max-width: 130px;
}
.extra-items button > img {
  width: 32px;
  height: 32px;
  object-fit: contain;
}
.extra-items.fossil {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  grid-template-rows: repeat(5, minmax(0, 1fr));
  width: min(255px, 100%);
  aspect-ratio: 1;
  margin-top: 4px;
}
.fossil i {
  border: 1px solid #344955;
  background: #15232c;
}
.fossil button {
  z-index: 1;
  max-width: none;
  min-height: 0;
  grid-template-rows: minmax(0, 1fr) auto;
  align-items: center;
  background: #293a43;
  border: 1px solid #635641;
}
.fossil button > img {
  width: 100%;
  height: 100%;
  max-height: 84px;
}
</style>

<style scoped>
.lad-empty-equipment {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 14px;
  padding: 18px;
  border: 1px solid var(--line, #364d5b);
  border-radius: 9px;
  background: var(--panel, #192831);
}
.lad-empty-equipment-icon {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border: 1px solid var(--line, #364d5b);
  border-radius: 8px;
  color: var(--accent, #e1bc83);
  font-size: 23px;
  background: var(--surface, #16232c);
}
.lad-empty-equipment strong {
  font-size: 14px;
}
.lad-empty-equipment p {
  margin: 4px 0 0;
  color: var(--muted, #adc0cb);
  line-height: 1.4;
}
</style>

<style scoped>
.lad-profile-header {
  align-items: stretch;
  column-gap: 18px;
  row-gap: 14px;
}
.lad-profile-header .character-identity {
  align-self: center;
  min-width: 0;
}
.lad-profile-metrics {
  flex-wrap: wrap;
  align-items: stretch;
  gap: 8px;
  min-width: 0;
}
.lad-profile-metric {
  display: grid;
  align-content: start;
  gap: 4px;
  min-width: 96px;
  padding: 8px 11px;
  border: 1px solid #3b505d;
  border-radius: 7px;
  background: #192832;
  color: #b7cbd7;
  font-size: 11px;
}
.lad-profile-metric b {
  font-size: 18px;
  font-variant-numeric: tabular-nums;
}
.lad-profile-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.lad-profile-chips small {
  padding: 2px 6px;
  border-radius: 4px;
  color: #b3dac9;
  background: #263d3f;
  font-size: 10px;
}
.lad-profile-chips .lad-profile-mismatch {
  color: #f0cd94;
  background: #42382f;
}
.lad-gear-quote {
  display: flex;
  flex-wrap: wrap;
  gap: 5px 12px;
}
.lad-archive-value {
  flex: 1 1 250px;
  max-width: 430px;
}
.lad-archive-value .coverage {
  flex-wrap: wrap;
  gap: 4px 8px;
}
.lad-quote-time {
  margin-left: auto;
  white-space: nowrap;
}
.lad-profile-source {
  flex: 1 1 100%;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px 8px;
  color: #b7cbd7;
  font-size: 11px;
}
.lad-profile-source strong {
  margin-right: 4px;
  color: #d3e2e8;
  font-weight: 600;
}
.lad-profile-source :is(span, time) {
  padding: 3px 7px;
  border: 1px solid #39515c;
  border-radius: 4px;
  background: #192832;
}
.lad-profile-toolbar {
  flex: 1 1 100%;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px 16px;
  padding-top: 12px;
  border-top: 1px solid #39515c;
  min-width: 0;
}
.lad-profile-snapshot {
  min-width: 0;
  max-width: 100%;
}
.lad-profile-snapshot label {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px 12px;
  padding: 6px 8px 6px 11px;
  border: 1px solid #508374;
  border-radius: 7px;
  background: #243d3c;
  color: #d3eddf;
  font-size: 12px;
  font-weight: 650;
}
.lad-profile-snapshot select {
  max-width: 100%;
  min-height: 30px;
  padding: 4px 8px;
  border: 1px solid #638e82;
  border-radius: 5px;
  background: #162a2c;
  color: #eef9f4;
  font: inherit;
}
.lad-profile-snapshot select:focus-visible {
  outline: 2px solid #a4dcca;
  outline-offset: 2px;
}
.lad-profile-snapshot-alert {
  display: block;
  margin-top: 5px;
  color: #f0cd94;
}
.lad-profile-archive,
.lad-profile-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.lad-profile-archive {
  color: #b7cbd7;
}
.lad-profile-actions {
  margin-inline-start: auto;
}
.lad-profile-actions button {
  margin: 0;
}
.lad-profile-battles {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 14px;
  margin-block: 10px;
  padding: 9px 12px;
  border: 1px solid #344852;
  border-radius: 7px;
  background: #192832;
  font-size: 12px;
}
.lad-profile-battles header,
.lad-profile-battles dl {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
}
.lad-profile-battles p,
.lad-profile-battles dl,
.lad-profile-battles dd {
  margin: 0;
}
.lad-profile-battles p,
.lad-profile-battles dt {
  color: #acc0ce;
}
.lad-profile-battles header span,
.lad-profile-battles dl div {
  padding: 3px 6px;
  border-radius: 4px;
  background: #253946;
  color: #dce8f0;
}
.lad-profile-battles dl div {
  display: flex;
  gap: 6px;
}
@container (max-width: 640px) {
  .lad-profile-metrics {
    margin-inline-start: 0;
  }
  .lad-profile-actions {
    margin-inline-start: 0;
  }
}
</style>
