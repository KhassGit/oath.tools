import { computed, ref, shallowRef } from 'vue';
import { useSavedSearches } from './useSavedSearches';
import { useItemScope } from './useItemScope';
import { useOfferPrices } from './useOfferPrices';
import { slotRules } from './slotRules.mjs';
import { filterListings, implicitKey, itemImplicitRows } from './listingFilters.mjs';
import { gameSearchRequest } from './staleMarketSearch.mjs';
import { buildBoardQuery } from './boardQuery.mjs';
import { priceByIdentity, selectInitialPriceCheckRules } from './scanResult.mjs';
import { createScanHandler } from './scanEvents';
import { previousOfferFromRow } from '../recentMarketOffers.mjs';
export function usePriceSearch() {
  const catalog = shallowRef({ bases: {}, uniques: {}, count: 0 }),
    item = shallowRef(null),
    widePreviousRows = shallowRef([]);
  const status = ref(''),
    showPicker = ref(true),
    lookup = ref(''),
    rarity = ref(''),
    currency = ref('');
  const mods = ref([]);
  const statGroups = ref([]);
  const priceCheckBaseReveal = ref(0);
  const sockets = ref('');
  const ranges = ref({});
  const buyout = ref({ min: '', max: '' });
  const rememberedSockets = ref('');
  function selectSockets(count) {
    rememberedSockets.value = count;
    sockets.value = count;
  }
  function toggleSockets(enabled) {
    sockets.value = enabled
      ? String(
          rememberedSockets.value !== ''
            ? rememberedSockets.value
            : (item.value?.socketInfo?.count ?? 1),
        )
      : '';
  }

  const startTrade = () => window.oath.control('trade-search');
  const gameNotice = ref(''),
    gameWarning = ref(false),
    gameUnsent = ref([]),
    gamePending = ref(false);
  let gameRequestId = 0;
  let gameTimer;
  function resetGameNotice() {
    clearTimeout(gameTimer);
    gameRequestId++;
    gameNotice.value = '';
    gameUnsent.value = [];
    gameWarning.value = false;
    gamePending.value = false;
  }
  function finishGameSearch(data) {
    if (!gamePending.value || data.requestId !== gameRequestId) return;
    clearTimeout(gameTimer);
    gamePending.value = false;
    const notices = {
      'open-required': 'Open Market → Buy in Broken Oath, then click again.',
      'manual-submit': gameUnsent.value.length
        ? 'Supported filters filled. Review them and click Search in the game.'
        : 'Filters filled. Click Search in the game.',
      submitted: '',
      failed: 'Could not confirm the filters. Check the game and try again.',
      unavailable: 'The game search is unavailable. Try again.',
    };
    gameNotice.value = Object.hasOwn(notices, data.result) ? notices[data.result] : notices.failed;
    gameWarning.value =
      gameUnsent.value.length > 0 || !['manual-submit', 'submitted'].includes(data.result);
  }
  function windowGameSearch() {
    if (gamePending.value) return;
    const { name, mods, unsupported, submit } = gameSearchRequest(
      gameQuery.value,
      item.value?.catalogStale,
    );
    gameUnsent.value = unsupported;
    if (!(name || mods) || name.length > 250 || mods.length > 250) {
      gameNotice.value =
        name || mods
          ? 'The game search is too long.'
          : 'Select a base or a supported filter first.';
      gameWarning.value = true;
      return;
    }
    const requestId = ++gameRequestId;
    gamePending.value = true;
    gameWarning.value = false;
    gameNotice.value = 'Checking Market → Buy…';
    window.oath.gameSearch({ name, mods, submit, requestId });
    gameTimer = setTimeout(() => finishGameSearch({ requestId, result: 'unavailable' }), 45000);
  }
  const gameQuery = computed(() => {
    const uniqueName = /^Emberforged /i.test(item.value?.title)
      ? item.value.title
      : catalog.value.uniques[item.value?.uid]?.[0] || item.value?.title;
    const name = (exactUnique.value ? uniqueName : catalog.value.bases[searchBase.value]) || '';
    const conditions = [
      slotFilter.value && 'Item type: ' + slotFilter.value,
      defenceFilter.value && 'Defences: ' + defenceFilter.value,
      levelMin.value && 'Item level ≥ ' + levelMin.value,
      levelMax.value && 'Item level ≤ ' + levelMax.value,
      currency.value && 'Currency: ' + currency.value,
      searchRarity.value && 'Rarity: ' + searchRarity.value,
      buyout.value.min !== '' && 'Price ≥ ' + buyout.value.min,
      buyout.value.max !== '' && 'Price ≤ ' + buyout.value.max,
      ...Object.entries(ranges.value)
        .filter(([, r]) => r.min || r.max)
        .map(
          ([key, r]) =>
            key + ': ' + [r.min && '≥ ' + r.min, r.max && '≤ ' + r.max].filter(Boolean).join(' '),
        ),
      ...enabledImplicits.value.map((label) => 'Implicit: ' + label),
    ].filter(Boolean);
    const { terms, unsupported } = buildBoardQuery({
      statGroups: statGroups.value,
      conditions,
      sockets: sockets.value,
    });
    return { name, mods: terms.join(', '), unsupported };
  });
  const {
    searchBase,
    wideRows,
    slotFilter,
    defenceFilter,
    slotLabels,
    defenceOptions,
    eligibleBase,
    baseChoices,
    setBaseFilter,
    changeBase,
    requestRows,
    levelMin,
    levelMax,
    searchRarity,
    exactUnique,
    setExact,
  } = useItemScope(catalog, item);
  const choices = computed(() => {
    const q = lookup.value.trim().toLowerCase();
    if (!q && item.value) return [];
    const bases = Object.entries(catalog.value.bases).map(([base, name]) => ({
      base,
      uid: '',
      name,
    }));
    const uniques = Object.entries(catalog.value.uniques).map(([uid, [name, base]]) => ({
      base,
      uid,
      name,
    }));
    const candidates =
      rarity.value === 'Unique' ? uniques : rarity.value ? bases : [...uniques, ...bases];
    return candidates
      .filter((r) =>
        (r.name + ' ' + r.uid + ' ' + r.base + ' ' + (catalog.value.baseHints?.[r.base] || ''))
          .toLowerCase()
          .includes(q),
      )
      .slice(0, q ? 50 : 12);
  });
  let pendingSearch = null;
  const activeQuery = computed(
    () =>
      item.value && {
        base: item.value.base,
        uid: item.value.uid || '',
        searchBase: searchBase.value,
        ...(slotFilter.value ? { slotFilter: slotFilter.value } : {}),
        ...(defenceFilter.value ? { defenceFilter: defenceFilter.value } : {}),
        exact: exactUnique.value,
        rarity: searchRarity.value,
        currency: currency.value,
        ...(sockets.value !== '' ? { sockets: sockets.value } : {}),
        min: levelMin.value,
        max: levelMax.value,
        ...(enabledImplicits.value.length ? { implicits: [...enabledImplicits.value] } : {}),
        mods: selected.value.map(({ label, ids, axes }) => ({ label, ids, axes })),
        groups: statGroups.value,
        ranges: ranges.value,
        buyout: buyout.value,
      },
  );
  const {
    favoriteLabel,
    emptyFavoriteLabel,
    removeLabel,
    favoritesOpen,
    favorites,
    favoriteUI,
    favoriteFilter,
    favoriteCategory,
    filteredFavorites,
    saveLabel,
    favoriteIds,
    searchId,
    toggleSearch,
    removeListing,
  } = useSavedSearches(catalog, item, slotRules, searchBase, activeQuery);
  function openFavorite(entry) {
    if (entry.route) {
      favoritesOpen.value = false;
      window.oath.openDestination(JSON.parse(JSON.stringify(entry.route)));
      return;
    }
    pendingSearch = { ...entry.query, card: entry.card };
    favoritesOpen.value = false;
    if (!pendingSearch.base) {
      startTrade();
      return;
    }
    window.oath.pick({ base: pendingSearch.base, uid: pendingSearch.uid, rarity: '' });
  }
  function restoreSearch(query) {
    enabledImplicits.value = [];
    slotFilter.value = query.slotFilter || '';
    defenceFilter.value = query.defenceFilter || '';
    changeBase(query.searchBase);
    exactUnique.value = query.exact;
    searchRarity.value = query.rarity;
    currency.value = query.currency;
    buyout.value = { min: '', max: '', ...query.buyout };
    ranges.value = JSON.parse(JSON.stringify(query.ranges || {}));
    selectSockets(query.sockets ?? '');
    levelMin.value = query.min;
    levelMax.value = query.max;
    statGroups.value = JSON.parse(JSON.stringify(query.groups || []));
    const legacy = [];
    for (const key of query.implicits || []) {
      const row = implicitRows.value.find(([id]) => id === key);
      legacy.push({
        key: 'Implicit|' + key,
        label: row?.[1] || key,
        implicit: row?.[1] || key,
        ids: [],
        side: 'Implicit',
        tier: '',
        min: '',
        max: '',
        weight: 1,
      });
    }
    for (const saved of query.mods || []) {
      const mod = mods.value.find((m) => m.label === saved.label);
      const bounds = (axis) => ({
        min: axis?.disabled ? '' : (axis?.value ?? ''),
        max: axis?.disabled ? '' : (axis?.max ?? ''),
      });
      legacy.push({
        key: 'item|' + saved.label,
        label: saved.label,
        ids: saved.ids,
        side: mod?.side,
        observed: mod?.vals || [],
        observedTier: mod?.tier,
        tier: '',
        weight: 1,
        ...bounds(saved.axes?.[0]),
        extraAxes: (saved.axes || []).slice(1).map(bounds),
      });
    }
    if (legacy.length)
      statGroups.value.unshift({
        id: 1 + Math.max(0, ...statGroups.value.map((g) => g.id)),
        type: 'AND',
        min: 1,
        max: '',
        rules: legacy,
      });
  }
  function pick(c) {
    window.oath.pick({ base: c.base, uid: c.uid, rarity: c.uid ? 'Unique' : rarity.value });
  }

  function resolveItem(data) {
    if (
      !data.background &&
      pendingSearch?.card &&
      data.base === pendingSearch.base &&
      (data.uid || '') === pendingSearch.uid
    )
      data = { ...data, ...pendingSearch.card };
    return data;
  }
  function itemGroups(selectObserved = false) {
    const rules = implicitRows.value.map(([key, label, side]) => ({
      key: 'Implicit|' + key,
      label,
      side: side || 'Implicit',
      implicit: label,
      ids: [],
      disabled:
        !selectObserved ||
        !(catalog.value.implicits?.[item.value?.base] || []).some(
          (line) => implicitKey(line) === key,
        ),
      min: '',
      max: '',
      tier: '',
      weight: 1,
    }));
    for (const mod of visibleMods.value) {
      rules.push({
        key: 'item|' + mod.label,
        label: mod.label,
        ids: mod.ids,
        side: mod.side,
        observed: mod.vals,
        observedTier: mod.tier,
        observedOrigin: mod.origin,
        effects: mod.runeEffects,
        disabled: !selectObserved,
        tier: '',
        weight: 1,
        min: mod.axes[0]?.value ?? '',
        max: '',
        extraAxes: mod.axes.slice(1).map((axis) => ({ min: axis.value ?? '', max: '' })),
      });
    }
    if (selectObserved) selectInitialPriceCheckRules(rules, item.value);
    return rules.length ? [{ id: 1, type: 'AND', min: 1, max: '', rules }] : [];
  }
  function invalidateModifierFilters() {
    statGroups.value = itemGroups();
    if (statGroups.value.length) statGroups.value[0].disabled = true;
    enabledImplicits.value = [];
    resetGameNotice();
  }
  function resetForItem(data) {
    const fromPriceCheck = ['ocr', 'clipboard'].includes(data.source);
    // Reset the disclosure for each new capture, not for updates to its offers.
    priceCheckBaseReveal.value = fromPriceCheck ? priceCheckBaseReveal.value + 1 : 0;
    const identityOnly = priceByIdentity(data) || data.identityOnly || data.olderRoll;
    statGroups.value = itemGroups(!identityOnly && fromPriceCheck);
    if (identityOnly && statGroups.value.length) statGroups.value[0].disabled = true;
    resetGameNotice();
    enabledImplicits.value = [];
    slotFilter.value = ['ocr', 'clipboard'].includes(data.source)
      ? data.slot || catalog.value.baseFilters?.[data.base]?.[0] || ''
      : '';
    defenceFilter.value = '';
    searchBase.value = data.base;
    ranges.value = {};
    buyout.value = { min: '', max: '' };
    selectSockets('');
    levelMin.value = '';
    levelMax.value = '';
    exactUnique.value = Boolean(data.uid);
    searchRarity.value = data.uid ? '' : data.rarity || '';
    if (
      !data.uid &&
      ['ocr', 'clipboard'].includes(data.source) &&
      ['Magic', 'Rare'].includes(data.rarity)
    )
      searchRarity.value = 'Non-unique';
    currency.value = '';
    lookup.value = '';
    showPicker.value = false;
    status.value = '';
    if (pendingSearch && data.base === pendingSearch.base && (data.uid || '') === pendingSearch.uid)
      restoreSearch(pendingSearch);
    pendingSearch = null;
  }
  const visibleMods = computed(() =>
    mods.value
      .filter((m) => m.vals.length || m.axes.some((axis) => !axis.disabled))
      .sort(
        (a, b) =>
          Number(!!b.vals.length) - Number(!!a.vals.length) || a.label.localeCompare(b.label),
      ),
  );
  const enabledImplicits = ref([]);
  const implicitRows = computed(() => {
    const base = item.value?.base || '';
    const catalogLines = catalog.value.implicits || {};
    const rows = itemImplicitRows(catalogLines[base], item.value?.implicit);
    if (item.value?.family === 'Gnome Made' || base.startsWith('gm_')) {
      const native = new Set((catalogLines[base] || []).map(implicitKey));
      return rows.map(([key, text]) => [key, text, native.has(key) ? 'Gnome Made' : '']);
    }
    if (!base.startsWith('ct_')) return rows;
    const original = Object.keys(catalogLines)
      .filter((id) => !id.startsWith('ct_') && base.endsWith('_' + id))
      .sort((a, b) => b.length - a.length)[0];
    if (!original) return rows;
    const ordinary = new Set(catalogLines[original].map(implicitKey));
    const special = new Set(
      (catalogLines[base] || []).map(implicitKey).filter((k) => !ordinary.has(k)),
    );
    return rows.map(([key, text]) => [key, text, special.has(key) ? 'Core Touched' : '']);
  });
  const matchingImplicitBases = computed(() => {
    if (!enabledImplicits.value.length) return null;
    return new Set(
      Object.entries(catalog.value.implicits || {})
        .filter(([, lines]) => {
          const keys = lines.map(implicitKey);
          return enabledImplicits.value.every((key) => keys.includes(key));
        })
        .map(([base]) => base),
    );
  });

  const selected = computed(() => mods.value.filter((m) => m.axes.some((a) => !a.disabled)));
  const selectedCount = computed(
    () =>
      selected.value.length +
      enabledImplicits.value.length +
      statGroups.value.reduce(
        (n, g) => n + (g.disabled ? 0 : g.rules.filter((r) => !r.disabled).length),
        0,
      ),
  );
  // Snapshot active rules once per edit before iterating the market listings.
  const activeGroups = computed(() =>
    statGroups.value
      .filter((group) => !group.disabled)
      .map(({ type, min, max, rules }) => ({
        type,
        min,
        max,
        rules: JSON.parse(JSON.stringify(rules.filter((rule) => !rule.disabled))),
      }))
      .filter((group) => group.rules.length),
  );
  const searchOptions = computed(() => ({
    base: searchBase.value,
    uniqueId: exactUnique.value ? item.value?.uid : '',
    emberforged: exactUnique.value && /^Emberforged /i.test(item.value?.title),
    legacyIdentityBase: exactUnique.value ? item.value?.legacyIdentityBase : undefined,
    rarity: searchRarity.value,
    sockets: sockets.value,
    minLevel: levelMin.value,
    maxLevel: levelMax.value,
    modifiers: selected.value,
    groups: activeGroups.value,
    ranges: ranges.value,
    baseFilters: catalog.value.baseFilters,
    implicitBases: matchingImplicitBases.value,
    implicits: catalog.value.implicits,
    eligibleBase,
  }));
  const scoped = computed(() => searchBase.value === item.value?.base);
  const hits = computed(() =>
    filterListings(
      scoped.value ? item.value?.rows || [] : wideRows.value || [],
      searchOptions.value,
    ),
  );
  const previousHits = computed(() =>
    filterListings(
      scoped.value ? item.value?.previousRows || [] : wideRows.value ? widePreviousRows.value : [],
      searchOptions.value,
    ),
  );
  const { display: pastDisplay } = useOfferPrices(previousHits, currency, catalog, buyout);
  const previousOffers = computed(() => pastDisplay.value.map(previousOfferFromRow));

  const { coins, display, groups, countSeller, emptyPriceReason } = useOfferPrices(
    hits,
    currency,
    catalog,
    buyout,
  );
  const currentBase = computed(() => catalog.value.bases[item.value?.base] || '');
  function clearFilters() {
    enabledImplicits.value = [];
    statGroups.value = itemGroups();
    slotFilter.value = '';
    defenceFilter.value = '';
    searchBase.value = item.value?.base;
    ranges.value = {};
    buyout.value = { min: '', max: '' };
    selectSockets('');
    levelMin.value = '';
    levelMax.value = '';
    currency.value = '';
    searchRarity.value = '';
    exactUnique.value = Boolean(item.value?.uid);
    for (const m of mods.value) for (const axis of m.axes) axis.disabled = true;
  }

  const receiveSearchEvent = createScanHandler({
    item,
    mods,
    showPicker,
    status,
    wideRows,
    widePreviousRows,
    catalog,
    searchBase,
    requestRows,
    finishGameSearch,
    resetGameNotice,
    resolveItem,
    preserveTrade: () => !pendingSearch,
    resetForItem,
    invalidateModifierFilters,
  });
  return {
    sockets,
    ranges,
    buyout,
    selectSockets,
    toggleSockets,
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
    levelMin,
    levelMax,
    searchRarity,
    exactUnique,
    setExact,
    favoriteLabel,
    emptyFavoriteLabel,
    removeLabel,
    favoritesOpen,
    favorites,
    favoriteUI,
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
    visibleMods,
    enabledImplicits,
    implicitRows,
    selectedCount,
    coins,
    emptyPriceReason,
    display,
    groups,
    countSeller,
    currentBase,
    clearFilters,
    receiveSearchEvent,
  };
}
