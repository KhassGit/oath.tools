import { formatUniqueMod, hasDisplayableUniqueMod } from './guides/formatUniqueMod.mjs';

export function marketModifierPreview(mods, reference, base, unique) {
  const valid = [];
  let missing = 0;
  for (const mod of mods ?? []) {
    if (!mod?.text || mod.text === 'Modifier description unavailable' || mod.unavailable === true)
      missing++;
    else valid.push(mod);
  }
  // These are reference ranges for the whole matching variant, never a guess
  // at the ordinal or roll on the live listing.
  const ranges =
    missing && unique && reference?.id === unique && reference.base === base
      ? (reference.lines || []).filter(hasDisplayableUniqueMod).map(formatUniqueMod)
      : [];
  return { valid, missing, ranges };
}
