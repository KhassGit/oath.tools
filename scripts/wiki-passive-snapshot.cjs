const { createHash, randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const { join } = require('node:path');
const { projectPublicPassives, projectPassiveWikiNodes } = require('../desktop/wiki-data.cjs');

const api = 'https://api.playbrokenoath.com/v1/';
const baseline = require('../desktop/guides/passiveStatSourcesVersion.json');
const maxBytes = 4 * 1024 * 1024;
const encode = (value) => Buffer.from(JSON.stringify(value) + '\n', 'utf8');
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const compare = (a, b) => a.build - b.build || a.hotfix - b.hotfix ||
  Date.parse(a.updated) - Date.parse(b.updated);
const order = (a, b) => a < b ? -1 : a > b ? 1 : 0;

async function json(response, limit) {
  if (!response.ok || !response.body) throw Error('Public API unavailable');
  const chunks = [];
  let length = 0;
  const reader = response.body.getReader();
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) throw Error('Public API response exceeds size limit');
      chunks.push(Buffer.from(value));
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function revision(index) {
  const { schema, game_build: build, patch, hotfix, game_data_updated_at: updated } = index;
  if (schema !== 2 || !Number.isSafeInteger(build) || build < 1 ||
      !Number.isSafeInteger(hotfix) || hotfix < 0 ||
      typeof patch !== 'string' || !/^\d{1,6}(?:\.\d{1,6}){0,3}$/.test(patch) ||
      typeof updated !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(updated) ||
      !Number.isFinite(Date.parse(updated)) || index.build_pending !== false ||
      !/^[a-f0-9]{16,64}$/.test(index.data_hash ?? '') ||
      !Array.isArray(index.files) || !index.files.includes('passive_tree.json'))
    throw Error('Unsupported or pending public data revision');
  return { build, patch, hotfix, updated: new Date(updated).toISOString(), indexHash: index.data_hash };
}

class IncompatiblePassiveRulesError extends Error {}

async function makeSnapshot(fetcher = fetch) {
  const signal = AbortSignal.timeout(15000);
  const get = async (path, limit = 128 * 1024) => json(
    await fetcher(api + path, { signal, redirect: 'error', credentials: 'omit' }), limit,
  );
  const index = await get('game-data/index.json');
  const source = revision(index);
  const version = await get('version.json');
  if (![1, 2].includes(version?.schema) || version.game_data?.game_build !== source.build ||
      version.game_data.patch !== source.patch ||
      (version.schema === 2 && (version.game_build !== source.build || version.patch !== source.patch)))
    throw Error('Official feeds disagree on the current patch');
  if (compare(source, baseline) < 0) throw Error('Public revision predates bundled baseline');
  if (index.rules_version === 2)
    throw new IncompatiblePassiveRulesError('Official rules v2 are incompatible with the legacy passive projection; preserving the previous snapshot');
  if (index.rules_version !== undefined && index.rules_version !== 1)
    throw Error('Unsupported official passive rules version');
  const raw = await get('game-data/passive_tree.json', maxBytes);
  if (!Array.isArray(raw?.nodes)) throw Error('Missing public nodes');
  const isPublic = (text) => typeof text === 'string' && !/^hidden$/i.test(text.trim());
  const tree = { nodes: raw.nodes.filter((n) => isPublic(n?.Id) && isPublic(n?.Name)).map((n) => ({
    Id: n.Id, Name: n.Name, Region: n.Region, Kind: n.Kind, Text: n.Text, Price: n.Price,
    Mods: n.Mods?.filter((m) =>
      isPublic(m?.Stat) && isPublic(m?.Mode) && Array.isArray(m?.Tags) && m.Tags.every(isPublic),
    ).sort((a, b) => order(JSON.stringify([a.Stat, a.Mode, a.Tags, a.Value]),
      JSON.stringify([b.Stat, b.Mode, b.Tags, b.Value]))),
  })) };
  if (new Set(tree.nodes.map((n) => n.Id)).size !== tree.nodes.length)
    throw Error('Duplicate public node identifier');
  const grouped = projectPublicPassives(tree);
  const passives = Object.fromEntries(Object.keys(grouped).sort().map((stat) =>
    [stat, grouped[stat].sort((a, b) => order(JSON.stringify(a), JSON.stringify(b)))],
  ));
  const nodes = projectPassiveWikiNodes(tree).sort((a, b) => order(a.id, b.id));
  const last = await get('game-data/index.json');
  if ((last.rules_version === undefined ? 1 : last.rules_version) !== (index.rules_version ?? 1) ||
      JSON.stringify(revision(last)) !== JSON.stringify(source))
    throw Error('Public revision changed during export');
  const payload = encode({ schema: 1, source, passives, nodes });
  if (payload.length > maxBytes) throw Error('Projection exceeds size limit');
  const digest = sha256(payload);
  return { payload, manifest: {
    schema: 1, source, payload: { file: `passives-${digest}.json`, bytes: payload.length, sha256: digest },
  } };
}

async function stage(dir, { manifest, payload }) {
  const manifestPath = join(dir, 'manifest.json');
  const previous = await fs.readFile(manifestPath, 'utf8').then(JSON.parse, (e) => {
    if (e.code !== 'ENOENT') throw e;
  });
  if (previous) {
    const diff = compare(manifest.source, previous.source);
    if (!Number.isFinite(diff) || diff < 0 ||
        (diff === 0 && !encode(manifest).equals(encode(previous))))
      throw Error('Refusing to overwrite an existing revision or regress');
  }
  const file = join(dir, manifest.payload.file);
  await fs.writeFile(file, payload, { flag: 'wx' }).catch(async (e) => {
    if (e.code !== 'EEXIST' || !(await fs.readFile(file)).equals(payload)) throw e;
  });
  const temp = join(dir, `.manifest-${randomUUID()}.tmp`);
  try {
    await fs.writeFile(temp, encode(manifest), { flag: 'wx' });
    await fs.rename(temp, manifestPath);
  } finally {
    await fs.rm(temp, { force: true });
  }
}

if (require.main === module) (async () => {
  if (process.argv.length !== 3) throw Error('Usage: node scripts/wiki-passive-snapshot.cjs <existing staging directory>');
  const snapshot = await makeSnapshot();
  await stage(process.argv[2], snapshot);
  console.log(JSON.stringify(snapshot.manifest));
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});

module.exports = { makeSnapshot, stage, sha256, IncompatiblePassiveRulesError };
