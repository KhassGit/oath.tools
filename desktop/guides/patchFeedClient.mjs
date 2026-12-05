import { PATCH_FEED_MAX_BYTES, parsePatchFeed } from './patchFeedContract.mjs';

export const PATCH_FEED_POLL_MS = 15 * 60 * 1000;
const TIMEOUT_MS = 5000;
const storageKey = 'oath-wiki-patch-feed-v1';

export function patchFeedEndpoint(config) {
  try {
    if (!config?.url || !config.origin) return null;
    const url = new URL(config.url);
    return url.protocol === 'https:' &&
      url.origin === config.origin &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
      ? url.href
      : null;
  } catch {
    return null;
  }
}
function lastGood(storage, endpoint) {
  try {
    if (!endpoint) return null;
    const raw = storage?.getItem(storageKey);
    if (!raw || raw.length > PATCH_FEED_MAX_BYTES + 1024) return null;
    const cached = JSON.parse(raw);
    return cached?.endpoint === endpoint ? parsePatchFeed(cached.feed) : null;
  } catch {
    return null;
  }
}
async function responseBody(response, signal, maxBytes) {
  if (
    !response.ok ||
    response.redirected ||
    !response.body ||
    !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') || '')
  )
    throw new TypeError('Unexpected patch feed response');
  const declared = response.headers.get('content-length');
  if (declared != null && (!/^\d+$/.test(declared) || Number(declared) > maxBytes))
    throw new TypeError('Patch feed exceeds byte limit');
  const reader = response.body.getReader(),
    utf8 = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0,
    text = '';
  try {
    for (;;) {
      signal.throwIfAborted();
      const { done, value } = await reader.read();
      if (done) return text + utf8.decode();
      bytes += value.byteLength;
      if (bytes > maxBytes) throw new TypeError('Patch feed exceeds stream limit');
      text += utf8.decode(value, { stream: true });
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}

export async function readPatchJson(response, signal, maxBytes = PATCH_FEED_MAX_BYTES) {
  return JSON.parse(await responseBody(response, signal, maxBytes));
}

export function createPatchFeed({
  config,
  storage,
  fetchImpl = globalThis.fetch,
  onChange = () => {},
  pollMs = PATCH_FEED_POLL_MS,
  timeoutMs = TIMEOUT_MS,
  retryMs = 15000,
  retryMaxMs = 120000,
  now = Date.now,
} = {}) {
  const endpoint = patchFeedEndpoint(config);
  let snapshot = lastGood(storage, endpoint),
    running = false,
    timer,
    request,
    lastStart = -Infinity,
    nextPoll = 0,
    failures = 0,
    retrying = false;
  function schedule() {
    clearTimeout(timer);
    if (!running || request) return;
    const remaining = nextPoll - now();
    if (remaining > 0) timer = setTimeout(schedule, remaining);
    else void refresh();
  }
  async function refresh() {
    if (!endpoint || !running || request) return;
    const controller = new AbortController();
    request = controller;
    lastStart = now();
    let timeout,
      healthy = false;
    try {
      const expired = new Promise((resolve) => {
        controller.signal.addEventListener('abort', () => resolve(null), { once: true });
        timeout = setTimeout(() => controller.abort(), timeoutMs);
      });
      const result = await Promise.race([
        Promise.resolve().then(async () => {
          const response = await fetchImpl(endpoint, {
            signal: controller.signal,
            redirect: 'error',
            credentials: 'omit',
            cache: 'no-store',
            referrerPolicy: 'no-referrer',
            headers: { Accept: 'application/json' },
          });
          if (response.url !== endpoint) throw new TypeError('Unexpected patch feed response URL');
          return parsePatchFeed(await readPatchJson(response, controller.signal));
        }),
        expired,
      ]);
      if (
        !result ||
        controller.signal.aborted ||
        !running ||
        request !== controller ||
        (snapshot &&
          (result.revision < snapshot.revision || result.generatedAt < snapshot.generatedAt))
      )
        return;
      if (snapshot && result.revision === snapshot.revision) {
        healthy = JSON.stringify(result) === JSON.stringify(snapshot);
        return;
      }
      snapshot = result;
      healthy = true;
      try {
        storage?.setItem(storageKey, JSON.stringify({ endpoint, feed: snapshot }));
      } catch {
        // A locked or full cache does not invalidate this in-memory snapshot.
      }
      onChange(snapshot);
    } catch {
      // Keep the last accepted snapshot if checks are temporarily unavailable.
    } finally {
      clearTimeout(timeout);
      if (request === controller) {
        request = undefined;
        retrying = !healthy;
        failures = healthy ? 0 : Math.min(failures + 1, 16);
        nextPoll = now() + (healthy ? pollMs : Math.min(retryMaxMs, retryMs * 2 ** (failures - 1)));
        schedule();
      }
    }
  }
  return {
    snapshot: () => snapshot,
    activate() {
      if (!endpoint || running) return;
      running = true;
      schedule();
    },
    deactivate() {
      running = false;
      clearTimeout(timer);
      if (request) {
        const interrupted = request;
        request = undefined;
        retrying = true;
        nextPoll = Math.max(now(), lastStart + retryMs);
        interrupted.abort();
      }
    },
    networkOnline() {
      if (!running || request || !retrying) return;
      nextPoll = Math.min(nextPoll, Math.max(now(), lastStart + retryMs));
      schedule();
    },
  };
}

const keyFor = (patch, hotfix) => patch + ':' + hotfix;
export const canonicalPatchId = ({ patch, hotfix }) =>
  'patch-' + patch + (hotfix ? '-hotfix-' + hotfix : '');

export function mergePatchFeed(bundled, snapshot) {
  if (!snapshot?.patches.length) return bundled;
  const merged = new Map(
    bundled.map((article) => [keyFor(article.patch, article.hotfix), article]),
  );
  for (const patch of snapshot.patches) {
    const key = keyFor(patch.patch, patch.hotfix);
    const previous = merged.get(key);
    merged.set(key, {
      ...patch,
      id: previous?.id || patch.id,
      category: 'patchNotes',
      group: 'gameUpdates',
      imageSrc: previous?.imageSrc || './currency/oathshard.png',
      aliases: previous?.aliases || [],
      paragraphs: [patch.summary],
      keys: [
        ...patch.sections.flatMap(([, lines]) => lines),
        ...[...(patch.comparisons || []), ...(patch.fileComparison?.rows || [])].map(
          ({ term, before, after }) => [term, before, after].join(' '),
        ),
      ].join(' '),
    });
  }
  return [...merged.values()];
}

export function findPatchArticle(notes, mark) {
  if (
    !mark?.id ||
    !['patchNotes', 'codex'].includes(mark.category) ||
    (mark.category === 'codex' && mark.id !== 'patch')
  )
    return;
  return notes.find((entry) => entry.id === mark.id || canonicalPatchId(entry) === mark.id);
}
