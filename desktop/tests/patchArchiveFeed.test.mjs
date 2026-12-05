import test from 'node:test';
import assert from 'node:assert/strict';
import {
  archiveAppliesToArticle,
  createPatchArchiveFeed,
  parsePatchArchive,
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
