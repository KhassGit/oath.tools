function validVersion(patch, hotfix) {
  return Number.isSafeInteger(patch) && patch > 0 && Number.isSafeInteger(hotfix) && hotfix >= 0;
}

const compare = (a, b) => a.patch - b.patch || a.hotfix - b.hotfix;

// The passive data source is independently verified by the main process. It
// cannot create an editorial entry or confirm game formulas.
export function patchDataWithoutNotes(source, articles) {
  if (
    !source ||
    source.bundled ||
    !validVersion(source.build, source.hotfix) ||
    typeof source.updated !== 'string' ||
    !Number.isFinite(Date.parse(source.updated))
  )
    return null;
  const version = { patch: source.build, hotfix: source.hotfix, cached: Boolean(source.cached) };
  return articles.some(
    (entry) => validVersion(entry?.patch, entry?.hotfix) && compare(entry, version) >= 0,
  )
    ? null
    : version;
}
