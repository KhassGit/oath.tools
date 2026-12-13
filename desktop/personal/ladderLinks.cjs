const nativePrefix = 'oathtools://view/ladder';
const handoff = 'https://khassgit.github.io/oath.tools/#';
const fields = {
  league: /^[a-z0-9]+-(?:sc|hc)-(?:trade|ssf)$/,
  hero: /^[a-f0-9]{16}$/,
  snapshot: /^[a-f0-9]{40}$/,
  time: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|\+00:00)$/,
};

function validate(entries) {
  const values = {};
  for (const [key, value] of entries) {
    if (
      !Object.hasOwn(fields, key) ||
      Object.hasOwn(values, key) ||
      typeof value !== 'string' ||
      !fields[key].test(value)
    )
      return null;
    values[key] = value;
  }
  if (!values.league || !values.hero || Boolean(values.snapshot) !== Boolean(values.time))
    return null;
  if (values.time && !Number.isFinite(Date.parse(values.time))) return null;
  return values;
}

function formatSharedLadderLink(input) {
  if (typeof input !== 'object' || !input || Array.isArray(input)) return null;
  const route = validate(Object.entries(input));
  if (!route) return null;
  return handoff + encodeURIComponent(nativePrefix + '?' + new URLSearchParams(route));
}

function parseSharedLadderLink(raw) {
  if (typeof raw !== 'string' || raw.length > 1024 || !raw.startsWith(nativePrefix + '?'))
    return null;
  if (raw.includes('#')) return null;
  return validate(new URLSearchParams(raw.slice(nativePrefix.length + 1)));
}

module.exports = { formatSharedLadderLink, parseSharedLadderLink };
