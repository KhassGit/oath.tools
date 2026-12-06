export function wikiPatchTarget(entry) {
  if (entry?.category === 'gems') {
    if (entry.group === 'active') return { table: 'skills', id: entry.id };
    if (entry.group === 'support') return { table: 'supports', id: entry.id };
  }
  if (entry?.category === 'passiveNodes' && entry.passiveNodeId)
    return { table: 'passives', id: entry.passiveNodeId };
  return null;
}

export function wikiCardPatchHistory(entry, snapshots) {
  const target = wikiPatchTarget(entry);
  if (!target) return [];
  const matches = [];
  const seen = new Set();
  for (const snapshot of snapshots.filter(Boolean)) {
    const key = JSON.stringify([
      snapshot.from.build,
      snapshot.from.hotfix,
      snapshot.to.build,
      snapshot.to.hotfix,
    ]);
    if (seen.has(key)) continue;
    seen.add(key);
    const changes = snapshot.changes.filter(
      (row) => row.table === target.table && row.id === target.id,
    );
    if (changes.length) matches.push({ ...snapshot, changes });
  }
  return matches.sort(
    (a, b) => b.to.build - a.to.build || (b.to.hotfix ?? -1) - (a.to.hotfix ?? -1),
  );
}

// The card may still be backed by local or bundled catalog data. Do not assign
// its whole card a patch based on one number, or silently overwrite the catalog.
export function earlierCardValue(entry, history) {
  const latest = history.flatMap((patch) =>
    patch.changes
      .filter((row) => row.file === 'skills.json' && row.field === 'Effectiveness')
      .map((row) => ({ ...row, build: patch.to.build })),
  )[0];
  return latest && typeof latest.after === 'number' && entry.stats?.Effectiveness === latest.before
    ? latest
    : null;
}
