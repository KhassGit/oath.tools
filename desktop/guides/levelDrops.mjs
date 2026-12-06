export function levelDrops(catalog, rl, rt) {
  const rows = [];
  if (!Number.isInteger(rl) || rl < 1 || rl > 200 || !Number.isInteger(rt) || rt < 0) return rows;
  for (const item of catalog) {
    for (const rate of item.rates) {
      if (rate.file !== 'Items/chase_sources113.json') continue;
      if ((rate.minRL || 0) > rl || (rate.minRT && (rl < 200 || rt < rate.minRT))) continue;
      rows.push({ item, rate });
    }
  }
  return rows;
}
