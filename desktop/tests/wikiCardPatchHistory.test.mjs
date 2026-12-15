import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  fetchPreviousPatchArchives,
  parsePatchArchive,
  patchArchiveForArticle,
} from '../guides/patchArchiveFeed.mjs';
import {
  earlierCardValue,
  wikiCardPatchHistory,
  wikiPatchFieldLabel,
} from '../guides/wikiCardPatchHistory.mjs';

const version = (build) => ({
  build,
  hotfix: null,
  url: `https://api.playbrokenoath.com/v1/static/b${build}/game_data/`,
});
const archive = (build, changes) =>
  parsePatchArchive({
    schema: 'patch-data-v1',
    source: 'official-game-archive',
    from: version(build - 1),
    to: version(build),
    granularity: 'archive-endpoints',
    changes,
    totalChanges: changes.length,
    truncated: false,
  });
const row = {
  table: 'skills',
  file: 'skills.json',
  id: 'blade_vortex',
  field: 'Effectiveness',
  before: 2.3054,
  after: 3.45,
};
const listed = {
  category: 'gems',
  group: 'active',
  id: 'blade_vortex',
  stats: { Effectiveness: 2.3054 },
};

test('only exact card identity and table match; known patch ranges stay newest first', () => {
  const prior = archive(103, [{ ...row, before: 1.8, after: 2.3054 }]);
  const newest = archive(104, [row, { ...row, id: 'another_skill' }]);
  const changes = wikiCardPatchHistory(listed, [prior, newest, newest]);
  assert.deepEqual(
    changes.map((x) => [x.to.build, x.changes.length]),
    [
      [104, 1],
      [103, 1],
    ],
  );
  assert.equal(earlierCardValue(listed, changes).build, 104);
  assert.equal(earlierCardValue({ ...listed, stats: { Effectiveness: 3.45 } }, changes), null);
  assert.deepEqual(wikiCardPatchHistory({ ...listed, group: 'support' }, [newest]), []);
  assert.deepEqual(wikiCardPatchHistory({ category: 'uniques', id: row.id }, [newest]), []);
});

test('passive history matches the physical node, not a similarly named or grouped variant', () => {
  const passive = { ...row, table: 'passives', file: 'passive_tree.json', id: 'node_a' };
  const doc = archive(104, [passive]);
  assert.deepEqual(
    wikiCardPatchHistory({ category: 'passiveNodes', id: 'group', passiveNodeId: 'node_a' }, [
      doc,
    ])[0].changes,
    [passive],
  );
  assert.deepEqual(
    wikiCardPatchHistory({ category: 'passiveNodes', id: 'node_a', passiveNodeId: 'node_b' }, [
      doc,
    ]),
    [],
  );
});

test('loading older patches stops on an archive with a mismatched pair', async () => {
  const bundled = archive(103, []);
  const newest = archive(106, []);
  const urls = [];
  const fetchImpl = async (url, opts) => {
    urls.push(url);
    assert.equal(opts.credentials, 'omit');
    assert.equal(opts.redirect, 'error');
    return urls.length === 1 ? Response.json(archive(105, [])) : Response.json(archive(102, []));
  };
  assert.deepEqual(
    (await fetchPreviousPatchArchives(newest, bundled, { fetchImpl })).map((x) => x.to.build),
    [105],
  );
  assert.deepEqual(
    urls.map((url) => new URL(url).pathname.split('/').pop()),
    ['104-105.json', '103-104.json'],
  );
});

test('a missing exact pair does not hide a verified older skill change', async () => {
  const bundled = archive(102, []);
  const newest = archive(107, []);
  const pairs = [];
  const fetchImpl = async (url) => {
    const pair = new URL(url).pathname.split('/').pop();
    pairs.push(pair);
    if (pair === '105-106.json') return new Response(null, { status: 404 });
    if (pair === '104-105.json') return Response.json(archive(105, [row]));
    return new Response(null, { status: 503 });
  };
  const snapshots = await fetchPreviousPatchArchives(newest, bundled, { fetchImpl });
  assert.deepEqual(pairs, ['105-106.json', '104-105.json', '103-104.json']);
  assert.deepEqual(
    wikiCardPatchHistory(listed, [newest, ...snapshots, bundled]).map(({ from, to }) => [
      from.build,
      to.build,
    ]),
    [[104, 105]],
  );
});

test('skill timeline preserves every recorded change in its version group', () => {
  const skillRows = [
    { ...row, before: 3.45, after: 13.8 },
    { ...row, field: 'EffectivenessEarly', before: 1.5, after: 1 },
    { ...row, field: 'EffectivenessEarlyHold', before: 12, after: 5 },
    { ...row, field: 'EffectivenessEarlyFull', before: 14, after: 20 },
  ];
  const older = archive(104, [row]);
  const unchanged = archive(106, [{ ...row, id: 'another_skill' }]);
  const latest = archive(107, skillRows);
  const history = wikiCardPatchHistory(listed, [latest, unchanged, older, latest]);

  assert.deepEqual(
    history.map(({ to }) => to.build),
    [107, 104],
  );
  assert.deepEqual(history[0].changes, skillRows);
  assert.deepEqual(history[1].changes, [row]);
  for (const change of skillRows) {
    const label = wikiPatchFieldLabel(change);
    assert.equal(label.split('|').filter(Boolean).length, 4);
    assert.doesNotMatch(label, /Effectiveness/);
  }
  assert.equal(wikiPatchFieldLabel({ ...row, field: 'FutureField' }), 'Future Field');
});

test('bundled skill history keeps earlier and latest rows without a network feed', () => {
  const bundled = JSON.parse(
    readFileSync(new URL('../guides/patch-archive-card-history.json', import.meta.url), 'utf8'),
  ).map(parsePatchArchive);
  assert.deepEqual(
    bundled.map((doc) => doc.to.build),
    [104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115],
  );
  const gatheringStorm = wikiCardPatchHistory(
    { category: 'gems', group: 'support', id: 'living_storm' },
    bundled,
  )[0];
  assert.equal(gatheringStorm.to.build, 110);
  assert.equal(gatheringStorm.changes[0].field, 'Description');
  assert.match(gatheringStorm.changes[0].after, /each other adds 25%/);
  const history = wikiCardPatchHistory({ ...listed, id: 'unholy_void' }, bundled);
  assert.deepEqual(
    history.map(({ to, changes: [row] }) => [to.build, row.field, row.after]),
    [
      [114, 'EffectivenessLate', 311.68],
      [113, 'EffectivenessLate', 415.575],
      [111, 'EffectivenessLate', 184.7],
      [108, 'EffectivenessLate', 102.617],
      [106, 'EffectivenessLate', 71.76],
      [105, 'EffectivenessLate', 62.4],
    ],
  );
});

test('Patch 113 has the exact bundled comparison with no network feed', () => {
  const bundled = JSON.parse(
    readFileSync(new URL('../guides/patch-archive-card-history.json', import.meta.url), 'utf8'),
  ).map(parsePatchArchive);
  const note = { patch: 113, hotfix: 0 };
  const oldFeed = bundled.find((comparison) => comparison.to.build === 112);
  const match = patchArchiveForArticle(note, [oldFeed, ...bundled]);
  assert.deepEqual([match.from.build, match.to.build, match.totalChanges], [112, 113, 33]);
  assert.equal(match.truncated, false);
  assert.equal(patchArchiveForArticle({ ...note, hotfix: 1 }, bundled), null);
});

test('Patch 114 comparison is bundled without changing the prior archive', () => {
  const bundled = JSON.parse(
    readFileSync(new URL('../guides/patch-archive-card-history.json', import.meta.url), 'utf8'),
  ).map(parsePatchArchive);
  const oldFeed = bundled.find((comparison) => comparison.to.build === 113);
  const note = { patch: 114, hotfix: 0 };
  const match = patchArchiveForArticle(note, [oldFeed, ...bundled]);
  assert.deepEqual([match.from.build, match.to.build, match.totalChanges], [113, 114, 116]);
  assert.equal(match.truncated, false);
  assert.equal(patchArchiveForArticle({ ...note, hotfix: 1 }, bundled), null);
  assert.equal(oldFeed.totalChanges, 33);
});

test('Patch 115 offline data records exact rows without treating its hotfix as known', () => {
  const bundled = JSON.parse(
    readFileSync(new URL('../guides/patch-archive-card-history.json', import.meta.url), 'utf8'),
  ).map(parsePatchArchive);
  const note = { patch: 115, hotfix: 0 };
  const match = patchArchiveForArticle(note, bundled);
  assert.deepEqual([match.from.build, match.to.build, match.totalChanges], [114, 115, 54]);
  assert.equal(match.truncated, false);
  assert.equal(patchArchiveForArticle({ ...note, hotfix: 1 }, bundled), null);
  const viper = wikiCardPatchHistory({ ...listed, id: 'viper_fang' }, bundled)[0];
  const row = viper.changes.find(({ field }) => field === 'EffectivenessLate');
  assert.deepEqual([viper.to.build, row.before, row.after], [115, 2.592, 5.1]);
  assert.equal(
    match.changes.some((change) => change.id === 'unholy_void'),
    false,
  );
});

test('Raise Zombie shows the exact nested 113 → 114 rows without changing the saved comparison', () => {
  const skill = { ...listed, id: 'summon_zombie' };
  const existing = archive(114, [{ ...row, before: 3.45, after: 13.8 }]);
  const history = wikiCardPatchHistory(skill, [existing]);
  const expected = [
    ['Minion.Count', 1, 2],
    ['Minion.DamageMult', 1.65, 2.6],
    ['Minion.AttackEvery', 1, 0.85],
  ];
  assert.deepEqual(
    history.map(({ from, to }) => [from.build, to.build]),
    [[113, 114]],
  );
  assert.deepEqual(
    history[0].changes.map(({ field, before, after }) => [field, before, after]),
    expected,
  );
  assert.deepEqual(wikiCardPatchHistory(skill, []), history);
  assert.equal(existing.changes.length, 1);
  assert.deepEqual(wikiCardPatchHistory({ ...skill, group: 'support' }, []), []);
  const future = archive(114, [{ ...history[0].changes[0], after: 3 }]);
  const [merged] = wikiCardPatchHistory(skill, [future]);
  assert.equal(merged.changes.length, 3);
  assert.equal(merged.changes.find(({ field }) => field === 'Minion.Count').after, 3);
  for (const change of history[0].changes) {
    assert.equal(wikiPatchFieldLabel(change).split('|').filter(Boolean).length, 4);
  }
});
