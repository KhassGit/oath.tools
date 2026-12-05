export function selectTrendUnit(requested, picked, series) {
  const preferred = requested || 'gloomsilver';
  if (preferred !== 'rivenstone') return preferred;
  if (picked && series[picked]?.length) return picked;
  const direct = series.rivenstone?.at(-1)?.date;
  const alternate = series.gloomsilver?.at(-1)?.date;
  return !direct || (alternate && Date.parse(alternate) > Date.parse(direct))
    ? 'gloomsilver'
    : 'rivenstone';
}

export function detailTrendPoints(history, identity) {
  if (!identity) return [];
  const exact = history.get(JSON.stringify(identity.slice(0, 5)));
  if (exact) return exact;
  if (identity[3]) return [];

  // A Price Check link may name a currency no longer present in the current
  // offers. Resolve the omitted slot only when history identifies a single one.
  const [base, unique, rarity, , coin] = identity;
  let points;
  for (const [key, series] of history) {
    const [itemBase, itemUnique, itemRarity, , itemCoin] = JSON.parse(key);
    if (itemBase !== base || itemUnique !== unique || itemRarity !== rarity || itemCoin !== coin)
      continue;
    if (points) return [];
    points = series;
  }
  return points ?? [];
}
