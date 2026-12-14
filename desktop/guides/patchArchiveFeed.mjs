import { createPatchFeed, readPatchJson } from './patchFeedClient.mjs';

export const PATCH_ARCHIVE_MAX_BYTES = 256 * 1024;
const maximumRows = 250;
const archiveOrigin = 'https://api.playbrokenoath.com';
const feedOrigin = 'https://raw.githubusercontent.com';
const feedUrl = feedOrigin + '/KhassGit/oath.tools/wiki-patch-data/patch-data-v1.json';
const files = {
  skills: ['skills.json', 'late2.json'],
  supports: ['supports.json'],
  passives: ['passive_tree.json'],
  oath_masteries: ['oath_masteries.json'],
};
const integer = (n, min) => Number.isSafeInteger(n) && n >= min;
const bounded = (v, max) => typeof v === 'string' && v.length <= max && !/[\p{Cc}\p{Cf}]/u.test(v);
const scalar = (v) => typeof v === 'boolean' || Number.isFinite(v) || bounded(v, 600);
const invalid = () => {
  throw new TypeError('Invalid official game archive comparison');
};
function fields(value, required, optional = []) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    !required.every((key) => Object.hasOwn(value, key)) ||
    !Object.keys(value).every((key) => required.includes(key) || optional.includes(key))
  )
    invalid();
}
function version(value) {
  fields(value, ['build', 'hotfix', 'url']);
  if (
    !integer(value.build, 1) ||
    (value.hotfix !== null && !integer(value.hotfix, 0)) ||
    value.url !== archiveOrigin + '/v1/static/b' + value.build + '/game_data/'
  )
    invalid();
  return { build: value.build, hotfix: value.hotfix, url: value.url };
}
const ordering = (a, b) => a.build - b.build || (a.hotfix ?? -1) - (b.hotfix ?? -1);
export function parsePatchArchive(input) {
  if (typeof input === 'string' && input.length > PATCH_ARCHIVE_MAX_BYTES) invalid();
  const data = typeof input === 'string' ? JSON.parse(input) : input;
  fields(data, [
    'schema',
    'source',
    'from',
    'to',
    'granularity',
    'changes',
    'totalChanges',
    'truncated',
  ]);
  const { schema, source, granularity, totalChanges, truncated } = data;
  if (
    schema !== 'patch-data-v1' ||
    source !== 'official-game-archive' ||
    granularity !== 'archive-endpoints' ||
    !integer(totalChanges, 0) ||
    typeof truncated !== 'boolean' ||
    !Array.isArray(data.changes) ||
    data.changes.length > maximumRows ||
    totalChanges < data.changes.length ||
    truncated !== totalChanges > data.changes.length
  )
    invalid();
  const from = version(data.from),
    to = version(data.to);
  if (ordering(from, to) >= 0) invalid();
  const keys = new Set();
  const changes = data.changes.map((row) => {
    fields(row, ['table', 'file', 'id', 'field', 'before', 'after'], ['name']);
    const { table, file, id, field, before, after, name } = row;
    const key = JSON.stringify([table, file, id, field]);
    if (
      !Object.hasOwn(files, table) ||
      !files[table].includes(file) ||
      !bounded(id, 160) ||
      !id.trim() ||
      !bounded(field, 200) ||
      !field.trim() ||
      (name !== undefined && (!bounded(name, 240) || !name.trim())) ||
      !scalar(before) ||
      !scalar(after) ||
      Object.is(before, after) ||
      keys.has(key)
    )
      invalid();
    keys.add(key);
    return { table, file, id, field, before, after, ...(name === undefined ? {} : { name }) };
  });
  return { schema, source, from, to, granularity, changes, totalChanges, truncated };
}

export function createPatchArchiveFeed(options = {}) {
  return createPatchFeed({
    ...options,
    config: { origin: feedOrigin, url: feedUrl },
    protocol: {
      storageKey: 'oath-wiki-patch-archive-v1',
      maxBytes: PATCH_ARCHIVE_MAX_BYTES,
      optional: true,
      rawText: true,
      parse: parsePatchArchive,
      judge(next, prior) {
        const delta = ordering(next.to, prior.to) || ordering(next.from, prior.from);
        if (delta < 0) return 'reject';
        return JSON.stringify(next) === JSON.stringify(prior) ? 'same' : 'replace';
      },
    },
  });
}

export function archiveAppliesToArticle(snapshot, article) {
  // A build archive with no declared hotfix is never attached to a hotfix note.
  return Boolean(
    snapshot &&
    article &&
    snapshot.to.build === article.patch &&
    (snapshot.to.hotfix ?? 0) === article.hotfix,
  );
}

function isAdjacentArchive(snapshot) {
  return snapshot?.from.build === snapshot?.to.build - 1;
}

export function patchArchiveForArticle(article, snapshots) {
  const matches = snapshots.filter((snapshot) => archiveAppliesToArticle(snapshot, article));
  return matches.find(isAdjacentArchive) ?? matches[0] ?? null;
}

export function missingExactArticlePatch(article, selected, bundledBuild, latestBuild) {
  if (
    article?.category !== 'patchNotes' ||
    article.hotfix !== 0 ||
    !integer(article.patch, 2) ||
    isAdjacentArchive(selected) ||
    article.patch <= bundledBuild ||
    article.patch > latestBuild
  )
    return null;
  return article.patch;
}

async function readAdjacentArchive(to, fetchImpl, signal) {
  const timeout = AbortSignal.timeout(6000);
  const request = signal ? AbortSignal.any([signal, timeout]) : timeout;
  request.throwIfAborted();
  const url = new URL(`history/${to - 1}-${to}.json`, feedUrl);
  const response = await fetchImpl(url.href, {
    signal: request,
    redirect: 'error',
    credentials: 'omit',
    cache: 'force-cache',
  });
  if (response.status === 404) return null;
  if (!response.ok || (response.url && response.url !== url.href)) invalid();
  const comparison = parsePatchArchive(
    await readPatchJson(response, request, PATCH_ARCHIVE_MAX_BYTES),
  );
  request.throwIfAborted();
  if (
    comparison.from.build !== to - 1 ||
    comparison.to.build !== to ||
    (comparison.from.hotfix ?? 0) !== 0 ||
    (comparison.to.hotfix ?? 0) !== 0
  )
    invalid();
  return comparison;
}

// A Patch Notes page needs one specific comparison, not the skill history window.
export async function fetchExactPatchArchive(to, { fetchImpl = globalThis.fetch, signal } = {}) {
  if (!integer(to, 2)) return null;
  try {
    return await readAdjacentArchive(to, fetchImpl, signal);
  } catch {
    return null;
  }
}

export async function fetchPreviousPatchArchives(
  newest,
  bundled,
  { fetchImpl = globalThis.fetch, signal } = {},
) {
  const versions = [];
  let to = newest.from.build;
  // Request only exact pairs. A missing pair does not invalidate older verified pairs.
  for (let i = 0; i < 6 && to > bundled.to.build; i++, to--) {
    try {
      const snapshot = await readAdjacentArchive(to, fetchImpl, signal);
      if (snapshot) versions.push(snapshot);
    } catch {
      break;
    }
  }
  return versions;
}
