const types = ['Physical', 'Fire', 'Cold', 'Lightning', 'Poison', 'Chaos'];

function segments(parts, dps) {
  if (!parts || typeof parts !== 'object' || Array.isArray(parts)) return [];
  const values = Object.entries(parts);
  if (values.some(([type, value]) => !types.includes(type) || !Number.isFinite(value) || value < 0))
    return [];
  const sum = values.reduce((total, [, value]) => total + value, 0);
  if (!Number.isFinite(sum) || sum <= 0 || Math.abs(sum - dps) > dps * 1e-6) return [];
  return types
    .filter((type) => Object.hasOwn(parts, type) && parts[type] > 0)
    .map((type) => ({ type, ratio: parts[type] / sum }));
}

/** Show only Builder data bound to the exact profile displayed by the reader. */
export function ladderDamageMix(row, contextState, profileSkills) {
  const values = row?.sim_skill_damage;
  if (!row?.simSource || contextState !== 'matches' || !values || typeof values !== 'object')
    return [];
  const rows = [...new Set(profileSkills)]
    .flatMap((id) => {
      if (typeof id !== 'string' || !Object.hasOwn(values, id)) return [];
      const value = values[id];
      if (!Number.isFinite(value?.dps) || value.dps <= 0) return [];
      return [{ id, dps: value.dps, parts: segments(value.by_type, value.dps) }];
    })
    .sort((a, b) => b.dps - a.dps);
  const hasMix = rows.some((row) => row.parts.length);
  const hasNeutralComparison =
    rows.length > 1 &&
    rows.every(({ id }) => Object.hasOwn(values[id], 'by_type') && values[id].by_type === null);
  return hasMix || hasNeutralComparison ? rows : [];
}
