export const passiveSourceKey = (name, region, stat, mode, tags, value) =>
  JSON.stringify([
    name,
    region || '',
    stat,
    mode,
    Array.isArray(tags) ? tags.join(', ') : tags,
    String(value),
  ]);

const identity = (name, region) => JSON.stringify([name, region || '']);

export function passiveSourceTargets(entries) {
  const sources = new Map(),
    identities = new Map();
  function add(index, key, entry) {
    if (!index.has(key)) index.set(key, new Map());
    index.get(key).set(entry.passiveNodeId, entry);
  }
  for (const entry of entries) {
    if (entry.category !== 'passiveNodes' || entry.passiveVersion?.rulesVersion === 2) continue;
    const variants = entry.passiveNodeIds.map((id) =>
      id === entry.passiveNodeId ? entry : { ...entry, passiveNodeId: id },
    );
    add(identities, identity(entry.title, entry.passiveRegion), entry);
    for (const [stat, mode, tags, value] of entry.rows || []) {
      const key = passiveSourceKey(entry.title, entry.passiveRegion, stat, mode, tags, value);
      for (const variant of variants) add(sources, key, variant);
    }
  }
  return (key, name, region) => {
    const exact = sources.get(key);
    if (exact) return [...exact.values()];
    // Some nodes include only a game description on their own page.
    const matching = identities.get(identity(name, region));
    if (matching?.size !== 1) return [];
    const [entry] = matching.values();
    return entry.rows?.length ? [] : [entry];
  };
}

export function passiveBookmarkId(entry) {
  return entry?.category === 'passiveNodes' && entry.passiveNodeId
    ? 'passive-' + entry.passiveNodeId
    : entry?.id || entry?.recipe || '';
}

export function findPassiveBookmark(entries, id) {
  if (!id?.startsWith('passive-')) return null;
  const physicalId = id.slice('passive-'.length);
  const entry = entries.find(
    (guide) => guide.category === 'passiveNodes' && guide.passiveNodeIds?.includes(physicalId),
  );
  return entry && entry.passiveNodeId !== physicalId
    ? { ...entry, passiveNodeId: physicalId }
    : entry || null;
}

export function passiveWikiEntries(nodes, version) {
  const seen = new Map();
  const { layout, ...provenance } = version;
  return [...nodes]
    .sort((a, b) => a.id.localeCompare(b.id))
    .flatMap((node) => {
      const { id, name, kind, region, text, price, mods } = node;
      // Identical repeatable nodes in a region share a reference page. Do not merge
      // different effects, branches, or individual keystones.
      const key =
        kind === 'Keystone' ? id : JSON.stringify([name, kind, region, text, price, mods]);
      if (seen.has(key)) {
        seen.get(key).passiveNodeIds.push(id);
        return [];
      }
      const headings = [],
        paragraphs = [];
      if (text) {
        headings.push('Effect|Эффект|效果|효과');
        paragraphs.push(text);
      }
      if (price) {
        headings.push('Trade-off|Ограничение|代价|대가');
        paragraphs.push(price);
      }
      const entry = {
        id: 'passive-' + id,
        category: 'passiveNodes',
        group: kind === 'Keystone' ? 'keystones' : 'treePassives',
        title: name,
        recipe: name,
        keys: region,
        desc: text,
        imageSrc: './currency/oathshard.png',
        headings,
        paragraphs,
        passiveVersion: provenance,
        ...(Array.isArray(layout) && { passiveLayout: layout }),
        passiveRegion: region,
        passiveNodeId: id,
        passiveNodeIds: [id],
        ...(mods?.length && {
          headers: [
            'Stat ID|ID характеристики|属性 ID|능력치 ID',
            'Mode|Режим|模式|방식',
            'Tags|Теги|标签|태그',
            'Data value|Значение в данных|数据值|데이터 값',
          ],
          rows: mods.map((row) => row.map(String)),
        }),
      };
      seen.set(key, entry);
      return [entry];
    });
}
