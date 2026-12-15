/** Shares of the positive damage totals saved in the selected game profile. */
export function ladderSavedDamage(values) {
  if (!values || typeof values !== 'object' || Array.isArray(values)) return [];
  const rows = Object.entries(values)
    .filter(([, value]) => Number.isFinite(value) && value > 0)
    .sort((a, b) => b[1] - a[1]);
  if (!rows.length) return [];

  // Normalize before summing so even very large finite totals cannot overflow.
  const scale = rows[0][1];
  const total = rows.reduce((sum, [, value]) => sum + value / scale, 0);
  return rows.map(([id, value]) => ({ id, value, share: value / scale / total }));
}
