const { encode, decode, archiveName } = require('./wiki-skill-archive.cjs');
const { compareSkillSnapshots } = require('./wiki-skill-diff.cjs');

const headKey = 'skills/head.json';
const headBytes = 2048;
const historyLimit = 12;
// Keep one extra predecessor so the earliest displayed interval still has both ends.
const revisionLimit = historyLimit + 1;
const namePattern = /^\d{17}-[a-f0-9]{64}\.json$/;
const revisionKey = (name) => 'skills/revisions/' + name.slice(0, 17) + '.json';

function parseHead(value) {
  if (!value) return null;
  const { body, etag } = value;
  if (!etag || typeof body !== 'string' || Buffer.byteLength(body) > headBytes)
    throw Error('Invalid skill archive head');
  const pointer = JSON.parse(body);
  const old = pointer.schema === 1;
  if (!old && pointer.schema !== 2) throw Error('Invalid skill archive head');
  const revisions = old
    ? [pointer.latest, ...(pointer.previous === null ? [] : [pointer.previous])]
    : pointer.revisions;
  // A v1 pair says nothing about revisions older than its previous entry.
  const complete = old ? pointer.previous === null : pointer.complete;
  if (typeof complete !== 'boolean' || !Array.isArray(revisions) ||
      !revisions.length || revisions.length > revisionLimit ||
      revisions.some((name, i) => typeof name !== 'string' || !namePattern.test(name) ||
        (i > 0 && name.slice(0, 17) >= revisions[i - 1].slice(0, 17))))
    throw Error('Invalid skill archive head');
  return { latest: revisions[0], revisions, complete, etag };
}

async function readRevision(store, name) {
  const item = await store.get(revisionKey(name), 2 * 1024 * 1024);
  if (!item) throw Error('Skill revision is missing');
  const snapshot = decode(item.body);
  if (archiveName(snapshot, item.body) !== name) throw Error('Skill revision digest mismatch');
  return snapshot;
}

async function readStoredSkillHistory(store, limit = historyLimit) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > historyLimit) throw Error('Invalid skill history limit');
  const head = parseHead(await store.get(headKey, headBytes));
  if (!head) return [];
  const window = head.revisions.slice(0, limit + 1);
  // Only names reached by the accepted head are read. Orphans may be retried,
  // but must never become part of the history merely by existing in storage.
  const snapshots = await Promise.all(window.map((name) => readRevision(store, name)));
  const entries = [];
  for (let i = 0; i < Math.min(limit, snapshots.length); i++) {
    const after = snapshots[i];
    const before = snapshots[i + 1];
    if (before) entries.push({ status: 'compared', source: after.source, comparison: compareSkillSnapshots(before, after) });
    else if (head.complete) entries.push({ status: 'baseline', source: after.source, comparison: null });
  }
  return entries;
}

async function readStoredSkillComparison(store) {
  return (await readStoredSkillHistory(store, 1))[0] ?? { status: 'unavailable', comparison: null };
}

// Store contract: get returns null or {body, etag}; put returns false only
// when the atomic condition fails. Storage/network failures must throw.
async function retainStoredSkillRevision(store, received) {
  const body = encode(received);
  const snapshot = decode(body);
  const name = archiveName(snapshot, body);
  const key = revisionKey(name);
  for (let attempt = 0; attempt < 4; attempt++) {
    const head = parseHead(await store.get(headKey, headBytes));
    const previous = head ? await readRevision(store, head.latest) : null;
    if (head?.latest === name) return { status: 'unchanged' };
    if (previous) compareSkillSnapshots(previous, snapshot);

    if (!(await store.put(key, body, { ifNoneMatch: '*' }))) {
      const existing = await store.get(key, 2 * 1024 * 1024);
      if (existing?.body !== body) throw Error('Conflicting payload for the same skill revision');
    }
    const names = [name, ...(head?.revisions ?? [])];
    const pointer = JSON.stringify({
      schema: 2, revisions: names.slice(0, revisionLimit),
      complete: (head?.complete ?? true) && names.length <= revisionLimit,
    });
    const condition = head ? { ifMatch: head.etag } : { ifNoneMatch: '*' };
    if (await store.put(headKey, pointer, condition)) return { status: head ? 'advanced' : 'baseline' };
  }
  throw Error('Skill archive head changed repeatedly; retry later');
}

async function pollStoredSkillRevision(store, fetcher = fetch) {
  const head = parseHead(await store.get(headKey, headBytes));
  const previous = head ? await readRevision(store, head.latest) : null;
  const { captureSkillSnapshot } = require('./compare-public-skills.cjs');
  const received = await captureSkillSnapshot('current', fetcher, previous?.source);
  if (received) await retainStoredSkillRevision(store, received);
  return readStoredSkillComparison(store);
}

module.exports = { readStoredSkillComparison, readStoredSkillHistory, retainStoredSkillRevision, pollStoredSkillRevision };
