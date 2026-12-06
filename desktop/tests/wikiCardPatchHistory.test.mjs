import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchPreviousPatchArchives, parsePatchArchive } from '../guides/patchArchiveFeed.mjs';
import { earlierCardValue, wikiCardPatchHistory } from '../guides/wikiCardPatchHistory.mjs';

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

test('loading older patches only accepts matching immutable pairs and stops on a gap', async () => {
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
