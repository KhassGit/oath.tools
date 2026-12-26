import { readPatchJson } from './patchFeedClient.mjs';

const api = 'https://api.playbrokenoath.com/v1/';
const names = ['affixes.json', 'affixes_riven.json'];
const maxTableBytes = 1024 * 1024;
const maxCacheChars = 1100 * 1024;
const timeoutMs = 10000;
export const affixRefreshInterval = 5 * 60 * 1000;
const buildNumber = (x) => Number.isSafeInteger(x) && x > 0 && x <= 999999;
const knownIdentifier = (x) => typeof x === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(x);
const safeText = (x) => typeof x === 'string' && x.length <= 160 && !/[\p{Cc}\p{Cf}]/u.test(x);
const tags = (x) => Array.isArray(x) && x.length <= 64 && x.every(safeText);
const finite = (x) => Number.isFinite(x) && Math.abs(x) <= 1e9;
const invalid = () => {
  throw Error('Unsupported official affix catalogue');
};

function selectIndex(index) {
  if (
    index?.schema !== 2 ||
    !buildNumber(index.game_build) ||
    !Number.isSafeInteger(index.hotfix) ||
    index.hotfix < 0 ||
    index.hotfix > 999 ||
    index.build_pending !== false ||
    index.archive !== `v1/static/b${index.game_build}` ||
    !/^[a-f0-9]{16,64}$/.test(index.data_hash ?? '') ||
    typeof index.game_data_updated_at !== 'string' ||
    !Number.isFinite(Date.parse(index.game_data_updated_at)) ||
    !Array.isArray(index.files) ||
    !names.every((name) => index.files.includes(name)) ||
    (index.rules_version !== undefined && ![1, 2].includes(index.rules_version))
  )
    invalid();
  return {
    kind: 'public',
    build: index.game_build,
    hotfix: index.hotfix,
    updated: index.game_data_updated_at,
    dataHash: index.data_hash,
    rulesVersion: index.rules_version ?? 1,
  };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const order = (a, b) =>
  a.build - b.build || a.hotfix - b.hotfix || Date.parse(a.updated) - Date.parse(b.updated);
const signature = ({ stat, mode, modTags, local, side, group }) => [
  stat,
  mode,
  modTags,
  local,
  side,
  group,
];

function tiers(row) {
  if (!Array.isArray(row.Tiers) || !row.Tiers.length || row.Tiers.length > 32) invalid();
  return row.Tiers.map((t) => {
    if (
      !finite(t?.Min) ||
      !finite(t?.Max) ||
      t.Min > t.Max ||
      ((t.Min2 != null || t.Max2 != null) &&
        (!finite(t.Min2) || !finite(t.Max2) || t.Min2 > t.Max2))
    )
      invalid();
    return [t.Min, t.Max, t.Min2 ?? null, t.Max2 ?? null];
  });
}
function readTable(raw) {
  if (!Array.isArray(raw?.affixes) || !raw.affixes.length || raw.affixes.length > 2000) invalid();
  const map = new Map();
  for (const row of raw.affixes) {
    if (
      !knownIdentifier(row?.Id) ||
      map.has(row.Id) ||
      !['Prefix', 'Suffix'].includes(row.Type) ||
      !safeText(row.Group) ||
      !tags(row.BaseTags) ||
      !tags(row.ExcludeTags) ||
      !safeText(row.Mod?.Stat) ||
      !safeText(row.Mod?.Mode) ||
      !tags(row.Mod?.Tags) ||
      (row.Mod.bLocal !== undefined && typeof row.Mod.bLocal !== 'boolean')
    )
      invalid();
    map.set(row.Id, {
      id: row.Id,
      side: row.Type,
      group: row.Group,
      tags: row.BaseTags,
      exclude: row.ExcludeTags,
      stat: row.Mod.Stat,
      mode: row.Mod.Mode,
      local: row.Mod.bLocal === true,
      modTags: [...row.Mod.Tags].sort(),
      tierValues: tiers(row),
    });
  }
  return map;
}

export function projectOfficialAffixes(ordinary, riven) {
  const ordinaryRows = readTable(ordinary),
    rivenRows = readTable(riven);
  const rows = new Map();
  for (const [id, row] of ordinaryRows) {
    // Official affixes.json mirrors the Riven entries in affixes_riven.json.
    // Use the dedicated table for these; never present the mirror as T1.
    const mirror = rivenRows.get(id);
    if (mirror && !same(row, mirror)) invalid();
    if (mirror) continue;
    if (id.startsWith('riven95_') && row.tags.includes('Riven95')) invalid();
    rows.set(id, { ...row, tiers: { 1: row.tierValues[0] } });
  }
  for (const [id, row] of rivenRows) {
    if (row.tierValues.length !== 1) invalid();
    const baseId = id.startsWith('riven95_') ? id.slice(8) : null;
    const candidate = rows.get(baseId);
    if (candidate && same(signature(candidate), signature(row))) {
      candidate.tiers[0] = row.tierValues[0];
      candidate.rivenId = id;
    } else {
      rows.set(id, { ...row, rivenId: id, tiers: { 0: row.tierValues[0] } });
    }
  }
  return Array.from(rows.values());
}

const snapshot = (source, tables, cached) => ({
  source,
  rows: projectOfficialAffixes(...tables),
  cached,
});

function storageKey(installedBuild) {
  // At most one installed-build slot plus one public-current slot.
  return 'oath-affix-catalog-v1:' + (installedBuild ? 'installed' : 'public');
}
function loadCached(storage, key, installedBuild) {
  try {
    const raw = storage?.getItem(key);
    if (!raw || raw.length > maxCacheChars) return null;
    const entry = JSON.parse(raw);
    const s = entry?.source;
    if (
      entry?.schema !== 1 ||
      !buildNumber(s?.build) ||
      (installedBuild && s.build !== installedBuild) ||
      !['public', 'archive'].includes(s.kind) ||
      (s.kind === 'archive' && (!installedBuild || s.hotfix !== null)) ||
      (s.kind === 'public' &&
        (!Number.isSafeInteger(s.hotfix) ||
          s.hotfix < 0 ||
          s.hotfix > 999 ||
          typeof s.updated !== 'string' ||
          !Number.isFinite(Date.parse(s.updated)) ||
          !/^[a-f0-9]{16,64}$/.test(s.dataHash ?? ''))) ||
      !Array.isArray(entry.tables) ||
      entry.tables.length !== 2
    )
      return null;
    return snapshot(s, entry.tables, true);
  } catch {
    return null;
  }
}

export function createPublicAffixCatalog({
  installedBuild: build,
  storage,
  fetcher = globalThis.fetch,
  timeout = timeoutMs,
} = {}) {
  const installedBuild = buildNumber(build) ? build : null;
  const key = storageKey(installedBuild);
  let current = loadCached(storage, key, installedBuild);
  let pending;
  async function load() {
    try {
      const signal = AbortSignal.timeout(timeout);
      const get = async (path, limit = maxTableBytes) =>
        readPatchJson(
          await fetcher(api + path, {
            signal,
            cache: 'no-store',
            credentials: 'omit',
            redirect: 'error',
          }),
          signal,
          limit,
        );
      const index = async () => selectIndex(await get('game-data/index.json', 256 * 1024));
      const first = await index();
      const archived = installedBuild && installedBuild !== first.build;
      // Older archived tables still use the legacy format, but a rules-v2 current
      // catalogue must never be projected as if Line were the old Mod.
      if (!archived && first.rulesVersion !== 1) invalid();
      const { kind, build, hotfix, updated, dataHash } = first;
      const currentSource = { kind, build, hotfix, updated, dataHash };
      // Refuse to reinterpret older installed data using the latest catalogue.
      const source = archived
        ? { kind: 'archive', build: installedBuild, hotfix: null }
        : currentSource;
      if (current?.source.kind === 'public' && source.kind === 'public') {
        const difference = order(source, current.source);
        if (difference < 0 || (difference === 0 && source.dataHash !== current.source.dataHash))
          return (current = { ...current, cached: true });
        if (difference === 0) return (current = { ...current, cached: false });
      }
      const folder = archived ? `static/b${installedBuild}/game_data/` : 'game-data/';
      const tables = await Promise.all(names.map((name) => get(folder + name)));
      const next = snapshot(source, tables, false);
      if (!same(first, await index())) invalid();
      current = next;
      try {
        const encoded = JSON.stringify({ schema: 1, source, tables });
        if (encoded.length <= maxCacheChars) storage?.setItem(key, encoded);
      } catch {
        // A disabled or full cache does not affect valid online data.
      }
      return current;
    } catch {
      return (current = current && { ...current, cached: true });
    }
  }
  return {
    snapshot: () => current,
    refresh() {
      pending ??= load().finally(() => (pending = undefined));
      return pending;
    },
  };
}

export function officialAffixRows(rows, reference) {
  const labels = new Map(reference.map((row) => [row.id, row]));
  return rows.map((row) => {
    const ref = labels.get(row.id);
    const label =
      ref?.key?.[0] === row.stat &&
      ref.key[1] === row.mode &&
      Boolean(ref.key[3]) === row.local &&
      same([...(ref.key[2] ?? [])].sort(), row.modTags)
        ? ref.label
        : [row.stat, row.mode, ...row.modTags].filter(Boolean).join(' · ');
    return { ...row, label };
  });
}
