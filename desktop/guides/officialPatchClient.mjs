import { PATCH_FEED_POLL_MS, readPatchJson } from './patchFeedClient.mjs';

const root = 'https://api.playbrokenoath.com/v1/';
const cacheKey = 'oath-wiki-official-patch-v1';
const maxBytes = 128 * 1024;
const labelFormat = /^\d{1,6}(?:\.\d{1,6}){0,3}$/;
const timeFormat = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
const hashFormat = /^[a-f0-9]{16,64}$/;

function accepted(data) {
  const { build, label, hotfix, updated, hash } = data || {};
  if (
    !Number.isSafeInteger(build) ||
    build < 1 ||
    !Number.isSafeInteger(hotfix) ||
    hotfix < 0 ||
    typeof label !== 'string' ||
    !labelFormat.test(label) ||
    typeof updated !== 'string' ||
    !timeFormat.test(updated) ||
    !Number.isFinite(Date.parse(updated)) ||
    typeof hash !== 'string' ||
    !hashFormat.test(hash)
  )
    return null;
  return { build, label, hotfix, updated: new Date(updated).toISOString(), hash };
}

export function confirmOfficialPatch(index, version) {
  const meta = version?.game_data;
  if (
    index?.schema !== 2 ||
    index.build_pending !== false ||
    ![1, 2].includes(version?.schema) ||
    meta?.game_build !== index.game_build ||
    meta?.patch !== index.patch ||
    (version.schema === 2 &&
      (version.game_build !== index.game_build || version.patch !== index.patch))
  )
    return null;
  return accepted({
    build: index.game_build,
    label: index.patch,
    hotfix: index.hotfix,
    updated: index.game_data_updated_at,
    hash: index.data_hash,
  });
}

function lastKnown(storage) {
  try {
    const raw = storage?.getItem(cacheKey);
    return raw && raw.length <= 1024 ? accepted(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function allowsNewer(next, previous) {
  return (
    !previous ||
    (next.build >= previous.build &&
      (next.build > previous.build || next.hotfix >= previous.hotfix) &&
      (next.updated > previous.updated ||
        (next.updated === previous.updated && JSON.stringify(next) === JSON.stringify(previous))))
  );
}

export function createOfficialPatchStatus({
  storage,
  fetchImpl = globalThis.fetch,
  onChange = () => {},
  now = Date.now,
  pollMs = PATCH_FEED_POLL_MS,
  timeoutMs = 5000,
} = {}) {
  let snapshot = lastKnown(storage),
    cached = Boolean(snapshot);
  let active = false,
    timer,
    request,
    nextCheck = -Infinity;
  const state = () => snapshot && { ...snapshot, cached };
  function schedule() {
    clearTimeout(timer);
    if (!active || request) return;
    const wait = nextCheck - now();
    if (wait > 0) timer = setTimeout(schedule, wait);
    else void refresh();
  }
  async function refresh() {
    const controller = new AbortController();
    request = controller;
    nextCheck = now() + pollMs;
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const get = async (path) => {
      const url = root + path;
      const response = await fetchImpl(url, {
        signal: controller.signal,
        redirect: 'error',
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
        headers: { Accept: 'application/json' },
      });
      if (response.url !== url) throw new TypeError('Unexpected public game data URL');
      return readPatchJson(response, controller.signal, maxBytes);
    };
    let confirmed;
    try {
      const aborted = new Promise((resolve) =>
        controller.signal.addEventListener('abort', () => resolve(null), { once: true }),
      );
      confirmed = await Promise.race([
        Promise.all([get('game-data/index.json'), get('version.json')]).then(([index, version]) =>
          confirmOfficialPatch(index, version),
        ),
        aborted,
      ]);
    } catch {
      controller.abort();
    } finally {
      clearTimeout(timeout);
    }
    if (request !== controller) return;
    request = undefined;
    if (active) {
      if (!controller.signal.aborted && confirmed && allowsNewer(confirmed, snapshot)) {
        const changed = cached || JSON.stringify(confirmed) !== JSON.stringify(snapshot);
        snapshot = confirmed;
        cached = false;
        if (changed) {
          try {
            storage?.setItem(cacheKey, JSON.stringify(snapshot));
          } catch {
            // Keep the accepted observation in memory.
          }
          onChange(state());
        }
      } else if (snapshot && !cached) {
        cached = true;
        onChange(state());
      }
    }
    schedule();
  }
  return {
    snapshot: state,
    activate() {
      if (active) return;
      active = true;
      schedule();
    },
    deactivate() {
      active = false;
      clearTimeout(timer);
      const old = request;
      request = undefined;
      old?.abort();
    },
  };
}
