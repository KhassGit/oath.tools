// Public navigation only: no local paths, private profile data or commands.
const scheme = 'oathtools:';
const token = /^[a-z0-9_][a-z0-9_.:-]{0,159}$/i;
const league = /^[a-z0-9]+-(?:sc|hc)-(?:trade|ssf)$/;
const hero = /^[a-f0-9]{16}$/;
const ladderRevision = /^[a-f0-9]{40}$/;
const captureTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/;
const marketCapture = /^\d{8}T\d{12}Z$/;
const rarity = /^(Normal|Magic|Rare|Unique|Primal)$/;
const mode = /^(database|forge|cube)$/;
const filters = { base: token, unique: token, rarity };
const routes = {
  home: {},
  guides: { mode, category: token, group: token, id: token, family: token, grip: token },
  market: { ...filters, league, view: token, coin: token, snapshot: marketCapture },
  ladder: { league, hero, snapshot: ladderRevision, time: captureTime },
  search: { ...filters, league },
};

function validRoute(section, entries) {
  if (typeof section !== 'string' || !Object.hasOwn(routes, section)) return null;
  const fields = routes[section];
  const route = { section };
  for (const [key, value] of entries) {
    if (
      !Object.hasOwn(fields, key) ||
      Object.hasOwn(route, key) ||
      typeof value !== 'string' ||
      !fields[key].test(value)
    )
      return null;
    route[key] = value;
  }
  if (route.unique && !route.base) return null;
  if (route.snapshot && !route.league) return null;
  if (route.time && (!route.snapshot || !Number.isFinite(Date.parse(route.time)))) return null;
  return route;
}

function formatPageLink(route) {
  if (!route || typeof route !== 'object' || Array.isArray(route)) return null;
  const { section, ...fields } = route;
  const entries = Object.entries(fields).sort(([a], [b]) => a.localeCompare(b, 'en'));
  if (!validRoute(section, entries)) return null;
  const search = new URLSearchParams(entries).toString();
  return scheme + '//view/' + section + (search ? '?' + search : '');
}

function parsePageLink(raw) {
  if (typeof raw !== 'string' || raw.length > 1024 || !raw.startsWith(scheme + '//view/'))
    return null;
  try {
    const url = new URL(raw);
    if (
      url.protocol !== scheme ||
      url.host !== 'view' ||
      url.username ||
      url.password ||
      url.hash ||
      raw.slice((scheme + '//view').length).split('?')[0] !== url.pathname
    )
      return null;
    return validRoute(url.pathname.slice(1), url.searchParams);
  } catch {
    return null;
  }
}

module.exports = { formatPageLink, parsePageLink };
