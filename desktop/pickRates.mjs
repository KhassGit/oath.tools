const skillKinds = ['skill', 'main', 'other'];
const unchangedId = (id) => id;
const selectedSkills = (rules) =>
  rules.filter(({ kind, exclude }) => skillKinds.includes(kind) && !exclude).map(({ id }) => id);

export function createSupportIdResolver(knownIds) {
  const byCaseFold = new Map();
  for (const id of knownIds) {
    const key = id.toLowerCase();
    if (!byCaseFold.has(key)) byCaseFold.set(key, id);
    else if (byCaseFold.get(key) !== id) byCaseFold.set(key, null);
  }
  return (id) => (typeof id === 'string' ? (byCaseFold.get(id.toLowerCase()) ?? id) : id);
}

export function buildFacets(hero, supportId = unchangedId) {
  const hasGear = Array.isArray(hero.gear_keys);
  const gear = hasGear ? hero.gear_keys : [];
  const valid = (id) =>
    typeof id === 'string' && id && !['hidden', 'none'].includes(id.toLowerCase());
  const main =
    valid(hero.sim_skill) && hero.sim_dps > 0
      ? hero.sim_skill
      : valid(hero.main_skill)
        ? hero.main_skill
        : null;
  const links = { ...(hero.skill_links || {}) };
  const exactSkillLinks = new Set(
    Object.entries(links)
      .filter(([id, ids]) => valid(id) && Array.isArray(ids))
      .map(([id]) => id),
  );
  if (valid(hero.main_skill)) links[hero.main_skill] ??= hero.main_supports || [];
  const supports = (ids) =>
    Array.isArray(ids) ? [...new Set(ids.filter(valid).map(supportId))] : [];
  for (const [skill, ids] of Object.entries(links)) links[skill] = supports(ids);
  const active = new Set(Object.keys(links).filter(valid));
  if (main) active.add(main);
  const hasSkillLinks = Boolean(hero.skill_links);
  const hasKeys = Array.isArray(hero.keys);
  if (!hasGear && !active.size && !hasKeys) return null;
  return {
    hasGear,
    supportId,
    hasSkillLinks,
    exactSkillLinks,
    hasKeys,
    links,
    skill: active,
    main: new Set(main ? [main] : []),
    other: new Set([...active].filter((id) => id !== main)),
    key: new Set((hero.keys || []).filter(valid)),
    support: new Set(
      hero.skill_links
        ? Object.values(hero.skill_links).flatMap(supports)
        : supports(hero.main_supports),
    ),
    unique: new Set(gear.map(([, unique]) => unique).filter(valid)),
    item: new Set(gear.flatMap(([base, unique]) => [valid(unique) ? unique : base]).filter(valid)),
  };
}
export function matchesPicks(facets, rules) {
  const skills = selectedSkills(rules);
  const supports = supportsForSkills(facets, skills);
  return rules.every(({ kind, id, exclude }) => {
    const present = kind === 'support' ? supports.has(facets.supportId(id)) : facets[kind].has(id);
    if (!exclude) return present;
    if (present) return false;
    if (kind === 'item' || kind === 'unique') return facets.hasGear;
    if (kind === 'key') return facets.hasKeys;
    if (kind === 'support') {
      // Equipment and the headline summary can find candidates, but they
      // cannot prove that a support is absent from the chosen skill links.
      return skills.length
        ? skills.every((skill) => facets.exactSkillLinks.has(skill))
        : facets.exactSkillLinks.size > 0;
    }
    if (kind === 'main') return facets.hasGear || facets.main.size > 0;
    return facets.hasGear || facets.hasSkillLinks;
  });
}
function supportsForSkills(facets, skills) {
  return skills.length ? new Set(skills.flatMap((id) => facets.links[id] || [])) : facets.support;
}
export function linkedSupports(facets, rules) {
  return supportsForSkills(facets, selectedSkills(rules));
}
export function pickCounts(profiles, kind, rules = []) {
  const counts = new Map();
  for (const facets of profiles)
    for (const id of kind === 'support' ? linkedSupports(facets, rules) : facets[kind])
      if (
        !skillKinds.includes(kind) ||
        matchesPicks(facets, [...rules, { kind, id, exclude: false }])
      )
        counts.set(id, (counts.get(id) || 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
