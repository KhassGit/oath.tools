function validVersion(patch, hotfix) {
  return Number.isSafeInteger(patch) && patch > 0 && Number.isSafeInteger(hotfix) && hotfix >= 0;
}

const compare = (a, b) => a.patch - b.patch || a.hotfix - b.hotfix;

// This observation comes from independent official metadata, not from the
// installed or selected passive table. It cannot certify any game formula.
export function patchDataWithoutNotes(source, articles) {
  if (
    !source ||
    !validVersion(source.build, source.hotfix) ||
    typeof source.label !== 'string' ||
    !/^\d{1,6}(?:\.\d{1,6}){0,3}$/.test(source.label) ||
    typeof source.updated !== 'string' ||
    !Number.isFinite(Date.parse(source.updated))
  )
    return null;
  const patch = /^\d+$/.test(source.label) ? Number(source.label) : null;
  const version = {
    patch,
    label: source.label,
    hotfix: source.hotfix,
    cached: Boolean(source.cached),
  };
  return patch != null &&
    articles.some(
      (entry) => validVersion(entry?.patch, entry?.hotfix) && compare(entry, version) >= 0,
    )
    ? null
    : version;
}
