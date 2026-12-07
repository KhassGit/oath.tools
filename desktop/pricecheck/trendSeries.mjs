// Adapt only observed, exact variant quotes to the existing chart row shape.
export function uniqueVariantTrendRow(snapshot, base, uid, forge, coin) {
  if (!base || !uid || (forge !== 0 && forge !== 2) || !Array.isArray(snapshot?.uniqueVariantRows))
    return;
  for (const row of snapshot.uniqueVariantRows) {
    if (!Array.isArray(row)) continue;
    const [itemBase, itemUid, itemForge, currency, median, minimum, count] = row;
    if (
      itemBase === base &&
      itemUid === uid &&
      itemForge === forge &&
      currency === coin &&
      Number.isFinite(count) &&
      count > 0 &&
      (Number.isFinite(median) || Number.isFinite(minimum))
    )
      return [base, uid, 'Unique', '', coin, median, minimum, count];
  }
}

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
