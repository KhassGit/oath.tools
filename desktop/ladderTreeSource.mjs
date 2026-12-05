const root = 'https://api.playbrokenoath.com/v1/';
const ttl = 3600000;

export function treeVersion(value) {
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

export async function resolveLadderTreeSource(saved, read) {
  const build = treeVersion(saved);
  if (build) return { build, reference: false };
  const index = await read(root + 'game-data/index.json', 300000);
  const current = treeVersion(index?.game_build);
  if (!current || index.build_pending !== false || index.archive !== 'v1/static/b' + current)
    throw Error('No confirmed reference archive');
  return { build: current, reference: true };
}

export async function readLadderTree(source, requested, read) {
  const data = await read(root + 'static/b' + source.build + '/passive_tree.json', ttl);
  if (!Array.isArray(data?.nodes) || !data.nodes.length || !treeVersion(data.Version))
    throw Error('Invalid passive tree');
  if (treeVersion(requested) && requested !== data.Version)
    throw Error('Different passive revision');
  return data.nodes;
}

export async function readLadderAscendancy(source, requested, heroClass, read) {
  const { Tree } = await read(root + 'static/b' + source.build + '/dragonling.json', ttl);
  const versions = [Tree, Tree?.Asc2].filter(
    (tree) => treeVersion(tree?.TreeVersion) && tree.Classes,
  );
  if (!versions.length) throw Error('Invalid ascendancy tree');
  const revision = treeVersion(requested);
  if (revision) {
    const matches = versions.filter((tree) => tree.TreeVersion === revision);
    if (matches.length !== 1) throw Error('Different ascendancy revision');
    return matches[0].Classes[heroClass] || [];
  }
  return [
    ...new Map(
      versions.flatMap((tree) => tree.Classes[heroClass] || []).map((node) => [node.Id, node]),
    ).values(),
  ];
}
