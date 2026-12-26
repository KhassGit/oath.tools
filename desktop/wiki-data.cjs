const { execFile } = require('node:child_process');
const path = require('node:path');
const { promisify } = require('node:util');
const exec = promisify(execFile);

const revisionSchema = 'file-metadata-v1';
async function installedRevision(root) {
  const fs = require('node:fs/promises');
  const { createHash } = require('node:crypto');
  const names = [
    '../Binaries/Win64/BrokenOath-Win64-Shipping.exe',
    '../Content/Paks/BrokenOath-Windows.pak',
  ];
  async function walk(relative) {
    const entries = await fs
      .readdir(path.join(root, relative), { withFileTypes: true })
      .catch((error) => {
        if (error.code === 'ENOENT') return [];
        throw error;
      });
    for (const entry of entries) {
      const file = relative + '/' + entry.name;
      if (entry.isDirectory()) await walk(file);
      else if (entry.name.toLowerCase().endsWith('.json')) names.push(file);
    }
  }
  for (const area of ['Catalog', 'Gameplay', 'Items', 'Rifts', 'Zones', 'UI']) await walk(area);
  const keys = names.map((name) => Buffer.from(name)).sort(Buffer.compare);
  const digest = createHash('sha256');
  const inspect = (key) =>
    fs.stat(path.join(root, key.toString()), { bigint: true }).catch((error) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
  for (let offset = 0; offset < keys.length; offset += 32) {
    const batch = keys.slice(offset, offset + 32);
    const stats = await Promise.all(batch.map(inspect));
    for (const [index, stat] of stats.entries()) {
      if (stat?.isFile()) digest.update(batch[index]).update(`\0${stat.size}\0${stat.mtimeNs}\0`);
    }
  }
  return digest.digest('hex');
}
exports.installedRevision = installedRevision;

function runInstalled() {
  return exec(path.join(process.resourcesPath, 'scanner', 'scanner.exe'), ['--wiki-data'], {
    windowsHide: true,
    timeout: 30000,
    maxBuffer: 32 * 1024 * 1024,
    encoding: 'utf8',
  });
}

// A single import serves windows opened together. Each subsequent Wiki opening
// checks the installation again, including Steam libraries moved since launch.
exports.registerWikiData = (
  ipcMain,
  userData,
  fetcher,
  { channelOrigin, readInstalled = runInstalled } = {},
) => {
  const publicPassives = createPublicWikiPassives(
    path.join(userData, 'wiki-public-passives-v1.json'),
    fetcher,
  );
  // The packaged default has no channel origin; tests inject their fixture here.
  const channel = channelOrigin
    ? require('./wiki-passive-channel.cjs').createWikiPassiveChannel(
        channelOrigin,
        path.join(userData, 'wiki-passive-channel-v1.json'),
        { fetcher },
      )
    : null;
  ipcMain.handle('public-wiki-passives', async () => {
    if (!channel) return publicPassives();
    const [snapshot, direct] = await Promise.all([channel(), publicPassives()]);
    if (!snapshot) return direct;
    const { build, hotfix, updated } = snapshot.source;
    const comparison = direct ? comparePassiveVersion(snapshot.source, direct) : 1;
    if (
      comparison < 0 ||
      (comparison === 0 && snapshot.cached && !direct.cached && direct.nodes.length)
    )
      return direct;
    return {
      build,
      hotfix,
      updated,
      passives: snapshot.passives,
      nodes: snapshot.nodes,
      cached: snapshot.cached,
      channelSnapshot: true,
    };
  });
  let pending, patchFile, marker;
  ipcMain.handle('wiki-patch-changed', async () => {
    if (!patchFile || !marker) return false;
    try {
      return (await installedRevision(patchFile)) !== marker;
    } catch {
      return false;
    }
  });
  ipcMain.handle('installed-wiki-data', () => {
    pending ??= readInstalled()
      .then(async ({ stdout }) => {
        const data = JSON.parse(stdout);
        if (!data) return null;
        // The scanner already checked this metadata before and after projection.
        // Old scanner payloads still get a local baseline, not a bypass.
        const root = data.root;
        const baseline =
          data.revisionSchema === revisionSchema &&
          typeof data.revision === 'string' &&
          /^[a-f0-9]{64}$/.test(data.revision)
            ? data.revision
            : await installedRevision(root).catch(() => null);
        patchFile = root;
        marker = baseline;
        delete data.root;
        delete data.revisionSchema;
        return data;
      })
      .catch(() => null)
      .finally(() => {
        pending = undefined;
      });
    return pending;
  });
};

const passiveApi = 'https://api.playbrokenoath.com/v1/game-data/';
const refreshInterval = 5 * 60 * 1000;
const maxTree = 4 * 1024 * 1024;

async function readJsonBody(response, limit) {
  if (!response.ok || !response.body) throw new Error('Public Wiki data unavailable');
  const chunks = [];
  let size = 0;
  const reader = response.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw new Error('Public Wiki data exceeds limit');
      chunks.push(Buffer.from(value));
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function selectPassiveIndex(index) {
  if (
    index?.schema !== 2 ||
    (index.rules_version !== undefined && ![1, 2].includes(index.rules_version)) ||
    (index.rules_version === 2 &&
      (index.build_pending !== false ||
        !/^[a-f0-9]{16,64}$/.test(index.data_hash ?? '') ||
        typeof index.patch !== 'string' ||
        !/^\d{1,6}(?:\.\d{1,6}){0,3}$/.test(index.patch))) ||
    !Number.isSafeInteger(index.game_build) ||
    index.game_build < 1 ||
    index.build_pending === true ||
    !Number.isSafeInteger(index.hotfix) ||
    index.hotfix < 0 ||
    !Number.isFinite(Date.parse(index.game_data_updated_at)) ||
    !Array.isArray(index.files) ||
    !index.files.includes('passive_tree.json')
  )
    throw new Error('Unknown public Wiki schema');
  return {
    build: index.game_build,
    hotfix: index.hotfix,
    updated: index.game_data_updated_at,
    dataHash: typeof index.data_hash === 'string' ? index.data_hash : undefined,
    ...(index.rules_version === 2 && { rulesVersion: 2, patch: index.patch }),
  };
}

function projectPublicPassives(tree) {
  if (!Array.isArray(tree?.nodes) || !tree.nodes.length) throw new Error('Missing passive tree');
  const groups = new Map();
  for (const node of tree.nodes) {
    if (!node || node.Id === 'hidden' || node.Name === 'hidden') continue;
    if (!Array.isArray(node.Mods) && node.Mods !== undefined) throw new Error('Invalid passives');
    for (const mod of node.Mods || []) {
      if (mod?.Stat === 'hidden' || mod?.Mode === 'hidden' || mod?.Tags?.includes?.('hidden'))
        continue;
      if (
        typeof node.Id !== 'string' ||
        typeof node.Name !== 'string' ||
        typeof node.Region !== 'string' ||
        typeof mod?.Stat !== 'string' ||
        !/^[A-Za-z0-9_]+$/.test(mod.Stat) ||
        mod.Stat === '__proto__' ||
        typeof mod.Mode !== 'string' ||
        !Array.isArray(mod.Tags) ||
        !mod.Tags.every((tag) => typeof tag === 'string') ||
        !Number.isFinite(mod.Value)
      )
        throw new Error('Invalid passive modifier');
      const key = JSON.stringify([mod.Stat, node.Name, node.Region, mod.Mode, mod.Tags, mod.Value]);
      if (!groups.has(key)) groups.set(key, new Set());
      groups.get(key).add(node.Id);
    }
  }
  if (!groups.size) throw new Error('Empty passive tree');
  const table = Object.create(null);
  for (const [key, ids] of groups) {
    const [stat, ...row] = JSON.parse(key);
    (table[stat] ||= []).push([...row, ids.size]);
  }
  return table;
}

// The Wiki displays the public tree's descriptions and trade-offs, not derived formulas.
const kinds = new Set(['Attribute', 'Choice', 'Keystone', 'Notable', 'Small', 'Socket']);
const publicText = (value) => (typeof value === 'string' ? value.trim().replaceAll('|', '｜') : '');

function projectPassiveWikiNodes(tree) {
  const nodes = [];
  const ids = new Set();
  for (const node of tree.nodes) {
    if (
      !kinds.has(node?.Kind) ||
      !/^[\w-]+$/.test(node.Id ?? '') ||
      node.Id === 'hidden' ||
      ids.has(node.Id)
    )
      continue;
    const name = publicText(node.Name);
    if (!name || name.toLowerCase() === 'hidden') continue;
    const text = publicText(node.Text);
    const price = publicText(node.Price);
    const mods = (node.Mods || [])
      .filter(
        ({ Stat, Mode, Tags, Value }) =>
          Stat !== 'hidden' &&
          Mode !== 'hidden' &&
          !Tags.includes('hidden') &&
          Number.isFinite(Value),
      )
      .map(({ Stat, Mode, Tags, Value }) => [
        publicText(Stat),
        publicText(Mode),
        Tags.map(publicText).join(', '),
        Value,
      ]);
    if (!text && !price && !mods.length) continue;
    ids.add(node.Id);
    nodes.push({
      id: node.Id,
      name,
      kind: node.Kind,
      region: publicText(node.Region),
      ...(text && { text }),
      ...(price && { price }),
      ...(!text && mods.length && { mods }),
    });
  }
  if (!nodes.some((node) => node.kind === 'Keystone' && node.text))
    throw new Error('Missing public Keystone descriptions');
  return nodes;
}

function projectPassiveLayout(tree) {
  const seen = new Set();
  return tree.nodes.flatMap((node) => {
    if (
      !/^[\w-]{1,120}$/.test(node?.Id ?? '') ||
      seen.has(node.Id) ||
      !Number.isFinite(node.X) ||
      !Number.isFinite(node.Y)
    )
      return [];
    seen.add(node.Id);
    return [
      [
        node.Id,
        node.X,
        node.Y,
        Array.isArray(node.Links)
          ? node.Links.filter((id) => typeof id === 'string' && /^[\w-]{1,120}$/.test(id))
          : [],
      ],
    ];
  });
}

// V2 modifiers contain new semantics. Official descriptions are the only source
// here: never fabricate old Mode/Tags/Value tuples from the new representation.
function validV2Modifier(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m) || 'Mode' in m || 'Value' in m) return false;
  return (
    (typeof m.Stat === 'string' &&
      m.Stat.length &&
      !/^hidden$/i.test(m.Stat) &&
      Number.isFinite(m.V) &&
      m.Rule === undefined) ||
    (typeof m.Rule === 'string' &&
      m.Rule.length &&
      !/^hidden$/i.test(m.Rule) &&
      m.Stat === undefined &&
      m.V === undefined &&
      (m.Args === undefined || (m.Args && typeof m.Args === 'object' && !Array.isArray(m.Args))))
  );
}

// Cache only the minimal validated discriminator, not arbitrary modifier metadata.
// The numeric field is used only to validate the envelope, never for a Wiki calculation.
function publicV2Modifiers(mods) {
  if (!Array.isArray(mods) || !mods.every(validV2Modifier))
    throw Error('Invalid rules-v2 modifiers');
  return mods.map((m) => (m.Stat === undefined ? { Rule: m.Rule } : { Stat: m.Stat, V: m.V }));
}

function projectPassiveRulesV2(tree) {
  if (
    !Number.isSafeInteger(tree?.version) ||
    tree.version < 1 ||
    !Array.isArray(tree.nodes) ||
    !tree.nodes.length
  )
    throw Error('Missing rules-v2 tree');
  const ids = new Set();
  const nodes = [],
    layout = [];
  for (const n of tree.nodes) {
    if (
      !n ||
      typeof n.Id !== 'string' ||
      !/^[\w-]{1,120}$/.test(n.Id) ||
      ids.has(n.Id) ||
      !(kinds.has(n.Kind) || n.Kind === 'Start') ||
      typeof n.Name !== 'string' ||
      !n.Name.trim() ||
      /^hidden$/i.test(n.Name.trim()) ||
      /^hidden$/i.test(n.Id) ||
      typeof n.Region !== 'string' ||
      typeof n.Text !== 'string' ||
      !Array.isArray(n.Mods) ||
      !n.Mods.every(validV2Modifier) ||
      (!n.Text.trim() && n.Mods.length) ||
      !Number.isFinite(n.X) ||
      !Number.isFinite(n.Y) ||
      !Array.isArray(n.Links) ||
      n.Links.some((id) => typeof id !== 'string' || !/^[\w-]{1,120}$/.test(id)) ||
      new Set(n.Links).size !== n.Links.length
    )
      throw Error('Invalid rules-v2 node');
    ids.add(n.Id);
    layout.push([n.Id, n.X, n.Y, n.Links]);
    if (n.Text.trim() && n.Kind !== 'Start')
      nodes.push({
        id: n.Id,
        name: publicText(n.Name),
        kind: n.Kind,
        region: publicText(n.Region),
        text: publicText(n.Text),
      });
  }
  if (
    !nodes.some((n) => n.kind === 'Keystone') ||
    layout.some(([, , , links]) => links.some((id) => !ids.has(id)))
  )
    throw Error('Incomplete rules-v2 tree');
  return { nodes, layout, layoutVersion: tree.version, passives: null };
}

function comparePassiveVersion(a, b) {
  return a.build - b.build || a.hotfix - b.hotfix || Date.parse(a.updated) - Date.parse(b.updated);
}

function createPublicWikiPassives(cacheFile, fetcher = globalThis.fetch, now = Date.now) {
  const fs = require('node:fs/promises');
  let pending;
  let lastCheck = -Infinity;
  let snapshot;
  let result;
  return () => {
    pending ??= (async () => {
      if (now() - lastCheck < refreshInterval) return result;
      lastCheck = now();
      if (!snapshot) {
        try {
          if ((await fs.stat(cacheFile)).size > maxTree) throw new Error('Wiki cache too large');
          const saved = JSON.parse(await fs.readFile(cacheFile, 'utf8'));
          if (
            [1, 2, 3, 4].includes(saved.schema) &&
            Number.isSafeInteger(saved.build) &&
            Number.isSafeInteger(saved.hotfix) &&
            Number.isFinite(Date.parse(saved.updated)) &&
            (saved.schema !== 4 ||
              (saved.rulesVersion === 2 &&
                typeof saved.patch === 'string' &&
                /^[a-f0-9]{16,64}$/.test(saved.dataHash ?? '')))
          )
            snapshot = {
              schema: saved.schema,
              build: saved.build,
              hotfix: saved.hotfix,
              updated: saved.updated,
              ...(saved.schema < 4 && { passives: projectPublicPassives(saved.tree) }),
              dataHash: saved.dataHash,
              ...(saved.schema < 4 && {
                nodes: saved.schema >= 2 ? projectPassiveWikiNodes(saved.tree) : [],
              }),
              ...(saved.schema === 4 && {
                ...projectPassiveRulesV2(saved.tree),
                rulesVersion: 2,
                patch: saved.patch,
              }),
              ...(saved.schema === 3 && {
                layout: projectPassiveLayout(saved.tree),
                layoutVersion: saved.tree.version,
              }),
              tree: saved.tree,
            };
        } catch {
          /* No valid saved snapshot yet. */
        }
      }
      const show = (cached) => {
        if (!snapshot) return null;
        const { build, hotfix, updated, passives, nodes, layout, layoutVersion, rulesVersion } =
          snapshot;
        return {
          build,
          hotfix,
          updated,
          passives,
          nodes,
          ...(layout?.length && { layout, layoutVersion }),
          ...(rulesVersion === 2 && { rulesVersion }),
          cached,
        };
      };
      try {
        const signal = AbortSignal.timeout(2800);
        const get = async (name, size) =>
          readJsonBody(
            await fetcher(passiveApi + name, { signal, redirect: 'error', credentials: 'omit' }),
            size,
          );
        const readIndex = async () => selectPassiveIndex(await get('index.json', 128 * 1024));
        const first = await readIndex();
        const comparison = snapshot ? comparePassiveVersion(first, snapshot) : 1;
        if (comparison < 0) return (result = show(true));
        const rulesV2 = first.rulesVersion === 2;
        if (snapshot?.rulesVersion === 2 && !rulesV2) throw Error('Public Wiki rules regressed');
        if (rulesV2) {
          const version = await readJsonBody(
            await fetcher('https://api.playbrokenoath.com/v1/version.json', {
              signal,
              redirect: 'error',
              credentials: 'omit',
            }),
            128 * 1024,
          );
          if (
            version.schema !== 2 ||
            version.game_build !== first.build ||
            version.patch !== first.patch ||
            version.game_data?.game_build !== first.build ||
            version.game_data?.patch !== first.patch
          )
            throw Error('Official feeds disagree');
          if (
            comparison === 0 &&
            snapshot.schema === 4 &&
            (snapshot.dataHash !== first.dataHash || snapshot.patch !== first.patch)
          )
            throw Error('Conflicting public rules-v2 revision');
        }
        if (
          comparison === 0 &&
          snapshot.schema === (rulesV2 ? 4 : 3) &&
          snapshot.dataHash === first.dataHash
        )
          return (result = show(false));
        const raw = await get('passive_tree.json', maxTree);
        // Keep the public article fields and the geometry from these exact same bytes.
        const tree = {
          version: raw.Version,
          nodes: raw.nodes.map((node) => ({
            Id: node.Id,
            Name: node.Name,
            Region: node.Region,
            Kind: node.Kind,
            Text: node.Text,
            Price: node.Price,
            X: node.X,
            Y: node.Y,
            Links: node.Links,
            Mods: rulesV2
              ? publicV2Modifiers(node.Mods)
              : node.Mods?.map((mod) => ({
                  Stat: mod.Stat,
                  Mode: mod.Mode,
                  Tags: mod.Tags,
                  Value: mod.Value,
                })),
          })),
        };
        const projected = rulesV2
          ? projectPassiveRulesV2(tree)
          : {
              passives: projectPublicPassives(tree),
              nodes: projectPassiveWikiNodes(tree),
              layout: projectPassiveLayout(tree),
              layoutVersion: tree.version,
            };
        const confirmed = await readIndex();
        if (
          comparePassiveVersion(confirmed, first) !== 0 ||
          confirmed.dataHash !== first.dataHash ||
          confirmed.rulesVersion !== first.rulesVersion ||
          confirmed.patch !== first.patch
        )
          throw new Error('Public Wiki data changed during refresh');
        snapshot = {
          schema: rulesV2 ? 4 : 3,
          ...first,
          tree,
          ...projected,
        };
        try {
          await fs.writeFile(
            cacheFile + '.tmp',
            JSON.stringify({ schema: rulesV2 ? 4 : 3, ...first, tree }),
          );
          await fs.rename(cacheFile + '.tmp', cacheFile);
        } catch {
          /* A read-only profile can still run with live data. */
        }
        return (result = show(false));
      } catch {
        return (result = show(true));
      }
    })().finally(() => {
      pending = undefined;
    });
    return pending;
  };
}

exports.createPublicWikiPassives = createPublicWikiPassives;
exports.projectPublicPassives = projectPublicPassives;
exports.projectPassiveWikiNodes = projectPassiveWikiNodes;
