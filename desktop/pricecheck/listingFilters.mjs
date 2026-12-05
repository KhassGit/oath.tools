import { matchesStatGroups } from '../statGroups.mjs';
export const ordinaryRarities = ['Normal', 'Magic', 'Rare'];
function matchesRarity(actual, filter) {
  return filter === 'Non-unique' ? ordinaryRarities.includes(actual) : !filter || filter === actual;
}
export function isDamageRange(label) {
  return /\bAdds X to Y .*Damage\b/i.test(label);
}
export function damageAverage(values) {
  return values.length >= 2 ? (Number(values[0]) + Number(values[1])) / 2 : undefined;
}
function filterRolls(mod, values) {
  const rolls =
    isDamageRange(mod.label) && mod.axes.length === 1 ? [damageAverage(values)] : values;
  return mod.axes.every(
    (axis, i) =>
      axis.disabled ||
      (rolls[i] != null &&
        (axis.value == null || rolls[i] >= axis.value) &&
        (axis.max == null || rolls[i] <= axis.max)),
  );
}
export function implicitKey(line) {
  return line
    .toLowerCase()
    .replace(/\s*[·•]\s*(adds|multiplies)\s*$/i, '')
    .replace(/^[\s•♦◆]+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function itemImplicitRows(catalogLines = [], scannedLines = []) {
  const rows = new Map();
  const catalogKeys = catalogLines.map(implicitKey);
  for (const line of [...catalogLines, ...scannedLines]) {
    const key = implicitKey(line);
    if (!key || /^core[ -]touched\s*:\s*drops only in the core\b/.test(key)) continue;
    if (/^rare base with one extra implicit[.!]?$/.test(key)) continue;
    rows.set(key, line);
  }
  for (const text of scannedLines) {
    const key = implicitKey(text);
    if (catalogKeys.includes(key)) continue;
    // OCR can stop at a coloured roll or return just the wrapped continuation.
    if (catalogKeys.some((full) => full.startsWith(key + ' ') || full.endsWith(' ' + key))) {
      rows.delete(key);
    }
  }
  return [...rows];
}

export function matchesUnique(row, id, emberforged, legacyBase) {
  return (
    row[1] === id &&
    (!legacyBase || row[0] === legacyBase) &&
    (emberforged ? row[13] === 2 : row[13] !== 2)
  );
}

export function filterListings(rows, options) {
  const ranges = Object.entries(options.ranges || {});
  return rows.filter((row) => {
    const [base, uniqueId, rarity, affixes, , , level, , openSlots, , tiers] = row;
    for (const [key, range] of ranges) {
      if (!range.min && !range.max) continue;
      const value = options.baseFilters?.[base]?.[2]?.[key];
      if (
        !Number.isFinite(value) ||
        (range.min && value < Number(range.min)) ||
        (range.max && value > Number(range.max))
      )
        return false;
    }
    if (options.sockets != null && options.sockets !== '' && row[11] !== Number(options.sockets))
      return false;
    if (options.implicitBases && !options.implicitBases.has(base)) return false;
    if (!options.eligibleBase(base)) return false;
    if (options.uniqueId) {
      if (!matchesUnique(row, options.uniqueId, options.emberforged, options.legacyIdentityBase))
        return false;
    } else {
      if (options.base && base !== options.base) return false;
      if (!matchesRarity(rarity, options.rarity)) return false;
    }
    if (options.minLevel !== '' && level < options.minLevel) return false;
    if (options.maxLevel !== '' && level > options.maxLevel) return false;
    return (
      matchesStatGroups(
        affixes,
        options.groups,
        tiers,
        options.baseFilters?.[base]?.[1],
        openSlots,
        row[12],
        options.implicits?.[base],
        uniqueId,
      ) &&
      options.modifiers.every((mod) =>
        mod.ids.some((id) => affixes[id] && filterRolls(mod, affixes[id])),
      )
    );
  });
}
