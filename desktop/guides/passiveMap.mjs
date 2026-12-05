export function compactPassiveLayout(nodes) {
  return nodes
    .filter(
      (node) => typeof node.Id === 'string' && Number.isFinite(node.X) && Number.isFinite(node.Y),
    )
    .map((node) => [node.Id, node.X, node.Y, Array.isArray(node.Links) ? node.Links : []]);
}

export function passiveMap(layout, id) {
  const byId = new Map(layout.map(([nodeId, x, y]) => [nodeId, { x, y }]));
  const selected = byId.get(id);
  if (!selected) return null;
  const edges = new Set(),
    dots = [];
  let left = Infinity,
    bottom = -Infinity,
    top = Infinity,
    right = -Infinity;
  for (const [nodeId, x, y, links] of layout) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    if (nodeId !== id) dots.push(`M${x} ${y}h.01`);
    for (const to of links) {
      const pair = nodeId < to ? [nodeId, to] : [to, nodeId];
      const key = JSON.stringify(pair);
      if (edges.has(key) || !byId.has(to) || to === nodeId) continue;
      edges.add(key);
    }
  }
  const lines = [...edges].map((key) => {
    const [from, to] = JSON.parse(key);
    const a = byId.get(from),
      b = byId.get(to);
    return `M${a.x} ${a.y}L${b.x} ${b.y}`;
  });
  const padding = 140;
  return {
    viewBox: [
      left - padding,
      top - padding,
      right - left + 2 * padding,
      bottom - top + 2 * padding,
    ].join(' '),
    dots: dots.join(' '),
    lines: lines.join(' '),
    selected,
  };
}

export function passiveMapForArticle({ nodeId, version, layout }, bundled) {
  if (Array.isArray(layout)) return passiveMap(layout, nodeId);
  const source = bundled.source;
  if (
    source &&
    !version?.publicSource &&
    version?.build === source.build &&
    version.hotfix === source.hotfix &&
    Date.parse(version.updated) === Date.parse(source.updated)
  )
    return passiveMap(bundled.nodes, nodeId);
  return null;
}
