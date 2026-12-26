import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createPublicAffixCatalog,
  officialAffixRows,
  projectOfficialAffixes,
} from '../guides/publicAffixCatalog.mjs';

const root = 'https://api.playbrokenoath.com/v1/';
const ordinaryUrl = root + 'game-data/affixes.json';
const rivenUrl = root + 'game-data/affixes_riven.json';
const indexUrl = root + 'game-data/index.json';
const index = (build, hotfix = 0, hash = '1234567890abcdef') => ({
  schema: 2,
  game_build: build,
  hotfix,
  game_data_updated_at: '2026-12-05T12:36:20Z',
  data_hash: hash,
  build_pending: false,
  archive: 'v1/static/b' + build,
  files: ['affixes.json', 'affixes_riven.json'],
});
const affix = (id, tag, min, max, Mod = {}) => ({
  Id: id,
  Type: 'Prefix',
  Group: 'Life',
  BaseTags: [tag],
  ExcludeTags: [],
  Mod: { Stat: 'Life', Mode: 'Flat', Tags: [], ...Mod },
  Tiers: [{ Min: min, Max: max, ILvl: 84 }],
});
const life = affix('life', 'Helm', 90, 104);
const t0 = affix('riven95_life', 'Riven95', 112, 122);
const table = (...affixes) => ({ affixes });
const reply = (json) =>
  new Response(JSON.stringify(json), { headers: { 'Content-Type': 'application/json' } });
function testStorage() {
  const values = new Map();
  return { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) };
}

test('official rows use declared T1 and T0, not mirrored T1 or market-scaled rolls', () => {
  const rows = projectOfficialAffixes(table(life, t0), table(t0));
  const [row] = officialAffixRows(rows, [
    { id: 'life', key: ['Life', 'Flat', [], false], label: '+X Life' },
  ]);
  assert.equal(row.label, '+X Life');
  assert.equal(rows.length, 1);
  assert.equal(row.rivenId, 'riven95_life');
  assert.deepEqual(row.tiers, { 0: [112, 122, null, null], 1: [90, 104, null, null] });
  assert.throws(() =>
    projectOfficialAffixes(table(life, t0), table(affix(t0.Id, 'Riven95', 125, 135))),
  );
  assert.throws(() => projectOfficialAffixes(table(life, t0), table(life)));
});

test('same-name IDs with changed local/stat signature stay separate; newly declared zero secondary is retained', () => {
  const newer = affix(t0.Id, 'Riven95', 112, 122, { bLocal: true });
  Object.assign(newer.Tiers[0], { Min2: 0, Max2: 0 });
  const rows = projectOfficialAffixes(table(life, newer), table(newer));
  assert.deepEqual(
    rows.map(({ id, tiers }) => [id, tiers]),
    [
      ['life', { 1: [90, 104, null, null] }],
      ['riven95_life', { 0: [112, 122, 0, 0] }],
    ],
  );
  assert.equal(
    officialAffixRows(rows, [
      { id: 'riven95_life', key: ['Life', 'Flat', [], false], label: 'invalid old label' },
    ])[1].label,
    'Life · Flat',
  );
});

test('current data refreshes on a settled new revision; a mismatched second index, regressions, and outage retain the good cache', async () => {
  const requests = [];
  let build = 103,
    hotfix = 0,
    second = 0,
    changing = false,
    outage = false;
  const storage = testStorage();
  const fetcher = async (url, opts) => {
    requests.push(url);
    assert.equal(opts.redirect, 'error');
    if (outage) throw Error('offline');
    if (url === indexUrl) return reply(index(build, changing && second++ ? hotfix + 1 : hotfix));
    if (url === ordinaryUrl) return reply(table(life, t0));
    if (url === rivenUrl) return reply(table(t0));
    throw Error('unapproved endpoint');
  };
  const loader = createPublicAffixCatalog({ storage, fetcher });
  await Promise.all([loader.refresh(), loader.refresh()]);
  assert.equal(requests.filter((x) => x === indexUrl).length, 2);
  assert.equal(loader.snapshot().source.build, 103);
  assert.equal(loader.snapshot().cached, false);
  hotfix = 1;
  changing = true;
  await loader.refresh();
  assert.equal(loader.snapshot().source.hotfix, 0);
  assert.equal(loader.snapshot().cached, true);
  changing = false;
  await loader.refresh();
  assert.equal(loader.snapshot().source.hotfix, 1);
  build = 102;
  await loader.refresh();
  assert.equal(loader.snapshot().source.build, 103);
  outage = true;
  const reopened = createPublicAffixCatalog({ storage, fetcher });
  const cached = await reopened.refresh();
  assert.equal(cached.source.hotfix, 1);
  assert.equal(cached.cached, true);
});

test('rules v2 does not feed the legacy affix decoder or replace its prior cache', async () => {
  let revision = index(124);
  const requested = [];
  const loader = createPublicAffixCatalog({
    storage: testStorage(),
    fetcher: async (url) => {
      requested.push(url);
      if (url === indexUrl) return reply(revision);
      return reply(url === ordinaryUrl ? table(life, t0) : table(t0));
    },
  });
  assert.equal((await loader.refresh()).source.build, 124);
  revision = { ...index(125), rules_version: 2 };
  requested.length = 0;
  const cached = await loader.refresh();
  assert.equal(cached.source.build, 124);
  assert.equal(cached.cached, true);
  assert.deepEqual(requested, [indexUrl]);
});

test('present installed older build reads only its own archive; offline wrong build never reuses cached ranges', async () => {
  const seen = [];
  const storage = testStorage();
  const fetcher = async (url) => {
    seen.push(url);
    if (url === indexUrl) return reply(index(103));
    const folder = root + 'static/b102/game_data/';
    if (url === folder + 'affixes.json') return reply(table(life, t0));
    if (url === folder + 'affixes_riven.json') return reply(table(t0));
    throw Error('wrong build');
  };
  const prior = createPublicAffixCatalog({ installedBuild: 102, storage, fetcher });
  await prior.refresh();
  assert.deepEqual(prior.snapshot().source, { kind: 'archive', build: 102, hotfix: null });
  assert.ok(!seen.includes(ordinaryUrl) && !seen.includes(rivenUrl));
  const offline = async () => {
    throw Error('offline');
  };
  assert.equal(
    (await createPublicAffixCatalog({ installedBuild: 102, storage, fetcher: offline }).refresh())
      .source.build,
    102,
  );
  assert.equal(
    await createPublicAffixCatalog({ installedBuild: 101, storage, fetcher: offline }).refresh(),
    null,
  );
});

test('pending official index never allows a table read or overwrites fallback', async () => {
  const urls = [];
  const loader = createPublicAffixCatalog({
    fetcher: async (url) => {
      urls.push(url);
      return reply({ ...index(103), build_pending: true });
    },
  });
  assert.equal(await loader.refresh(), null);
  assert.deepEqual(urls, [indexUrl]);
});
