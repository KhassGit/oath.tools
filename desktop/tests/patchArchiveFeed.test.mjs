import test from 'node:test';
import assert from 'node:assert/strict';
import {
  archiveAppliesToArticle,
  createPatchArchiveFeed,
  fetchExactPatchArchive,
  missingExactArticlePatch,
  parsePatchArchive,
  patchArchiveForArticle,
} from '../guides/patchArchiveFeed.mjs';

const origin = 'https://api.playbrokenoath.com/v1/static/b';
const source = (build) => ({ build, hotfix: null, url: origin + build + '/game_data/' });
const change = {
  table: 'skills',
  file: 'skills.json',
  id: 'power_shot',
  field: 'Damage',
  before: 42,
  after: 50,
};
const fixture = {
  schema: 'patch-data-v1',
  source: 'official-game-archive',
  from: source(102),
  to: source(103),
  granularity: 'archive-endpoints',
  changes: [change],
  totalChanges: 1,
  truncated: false,
};

test('accepts exact source, stable identity, scalar values, and does not infer a hotfix', () => {
  const result = parsePatchArchive(JSON.stringify(fixture));
  assert.deepEqual(result, fixture);
  const blank = { ...fixture, changes: [{ ...change, before: '', after: 'New text' }] };
  assert.deepEqual(parsePatchArchive(blank), blank);
  assert.equal(archiveAppliesToArticle(result, { patch: 103, hotfix: 0 }), true);
  assert.equal(archiveAppliesToArticle(result, { patch: 103, hotfix: 1 }), false);
  assert.equal(archiveAppliesToArticle(result, null), false);
  for (const bad of [
    { ...fixture, source: 'in-game-guide' },
    { ...fixture, source: 'https://other.invalid' },
    { ...fixture, to: { ...source(103), url: origin + '101/game_data/' } },
    { ...fixture, to: source(101) },
    { ...fixture, changes: [{ ...change, file: '../leak.json' }] },
    { ...fixture, changes: [{ ...change, file: 'passive_tree.json' }] },
    { ...fixture, changes: [{ ...change, id: '' }] },
    { ...fixture, changes: [{ ...change, before: null }] },
    { ...fixture, changes: [{ ...change, before: 50 }] },
    { ...fixture, changes: [change, change], totalChanges: 2 },
    { ...fixture, totalChanges: 2 },
  ])
    assert.throws(() => parsePatchArchive(bad), TypeError);
});

test('GitHub Raw plain JSON uses a separate offline cache; bad downloads leave it intact', async () => {
  const state = new Map([['oath-wiki-patch-feed-v1', 'do not touch']]);
  const storage = { getItem: (k) => state.get(k), setItem: (k, v) => state.set(k, v) };
  const calls = [];
  let failure = false;
  const fetchImpl = async (url) => {
    calls.push(url);
    if (failure) throw Error('offline');
    const response = new Response(JSON.stringify(fixture), {
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
    Object.defineProperty(response, 'url', { value: url });
    return response;
  };
  const make = () => createPatchArchiveFeed({ storage, fetchImpl });
  const first = make();
  first.activate();
  await new Promise((resolve) => setImmediate(resolve));
  first.deactivate();
  assert.equal(
    calls[0],
    'https://raw.githubusercontent.com/KhassGit/oath.tools/wiki-patch-data/patch-data-v1.json',
  );
  assert.equal(state.get('oath-wiki-patch-feed-v1'), 'do not touch');
  assert.deepEqual(first.snapshot(), fixture);
  failure = true;
  const second = make();
  assert.deepEqual(second.snapshot(), fixture);
  second.activate();
  await new Promise((resolve) => setImmediate(resolve));
  second.deactivate();
  assert.deepEqual(second.snapshot(), fixture);
});

test('keeps an older patch comparison when the latest feed advances', async () => {
  const older = { ...fixture, from: source(113), to: source(114) };
  const newer = { ...fixture, from: source(114), to: source(115) };
  const article = { patch: 114, hotfix: 0 };
  assert.deepEqual(patchArchiveForArticle(article, [older]), older);
  assert.equal(patchArchiveForArticle(article, [newer]), null);
  const calls = [];
  const exact = await fetchExactPatchArchive(114, {
    fetchImpl: async (url, options) => {
      calls.push(url);
      assert.equal(options.redirect, 'error');
      assert.equal(options.credentials, 'omit');
      const response = Response.json(older);
      Object.defineProperty(response, 'url', { value: url });
      return response;
    },
  });
  assert.deepEqual(calls, [
    'https://raw.githubusercontent.com/KhassGit/oath.tools/wiki-patch-data/history/113-114.json',
  ]);
  assert.deepEqual(patchArchiveForArticle(article, [newer, exact]), older);
  assert.equal(patchArchiveForArticle({ ...article, hotfix: 1 }, [newer, exact]), null);
});

test('rejects adjacent archive misses, incorrect revisions, redirects and cancellation', async () => {
  const controller = new AbortController();
  const older = { ...fixture, from: source(113), to: source(114) };
  for (const [doc, status, otherUrl] of [
    [older, 404],
    [fixture, 200],
    [{ ...older, to: { ...older.to, hotfix: 1 } }, 200],
    [older, 200, 'https://example.invalid/113-114.json'],
  ]) {
    const result = await fetchExactPatchArchive(114, {
      fetchImpl: async (url) => {
        const response = Response.json(doc, { status });
        Object.defineProperty(response, 'url', { value: otherUrl ?? url });
        return response;
      },
    });
    assert.equal(result, null);
  }
  assert.equal(
    await fetchExactPatchArchive(114, {
      signal: controller.signal,
      fetchImpl: async (url) => {
        controller.abort();
        const response = Response.json(older);
        Object.defineProperty(response, 'url', { value: url });
        return response;
      },
    }),
    null,
  );
});

test('an exact adjacent archive takes precedence over an aggregate ending at the same build', () => {
  const aggregate = { ...fixture, from: source(113), to: source(115) };
  const exact = { ...fixture, from: source(114), to: source(115) };
  const note = { category: 'patchNotes', patch: 115, hotfix: 0 };
  assert.equal(patchArchiveForArticle(note, [aggregate, exact]), exact);
  assert.equal(patchArchiveForArticle(note, [aggregate]), aggregate);
  assert.equal(missingExactArticlePatch(note, aggregate, 113, 115), 115);
  assert.equal(missingExactArticlePatch(note, exact, 113, 115), null);
  assert.equal(missingExactArticlePatch({ ...note, patch: 114 }, null, 113, 115), 114);
  assert.equal(missingExactArticlePatch({ ...note, patch: 116 }, null, 113, 115), null);
  assert.equal(missingExactArticlePatch({ ...note, hotfix: 1 }, null, 113, 115), null);
});
