// Compare public table fields, not observed damage or inferred balance.
const fields = Object.freeze([
  'Effectiveness', 'EffectivenessEarly', 'EffectivenessLate', 'ManaCost', 'Cooldown',
]);
const isString = (value, limit) => typeof value === 'string' && value.length > 0 && value.length <= limit;

function skillRevision(index) {
  const { schema, game_build: build, patch, hotfix, game_data_updated_at: stamp, data_hash: hash } = index;
  if (schema !== 2 || !Number.isSafeInteger(build) || build < 1 ||
      !Number.isSafeInteger(hotfix) || hotfix < 0 ||
      !isString(patch, 32) || !/^\d{1,6}(?:\.\d{1,6}){0,3}$/.test(patch) ||
      !isString(stamp, 40) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(stamp) ||
      !Number.isFinite(Date.parse(stamp)) || !isString(hash, 64) || !/^[a-f0-9]{16,64}$/.test(hash) ||
      !Array.isArray(index.files) || !index.files.includes('skills.json') || index.build_pending !== false)
    throw Error('Unsupported or pending public skills revision');
  return { build, patch, hotfix, updated: new Date(stamp).toISOString(), hash };
}

function skillSnapshot(index, table) {
  const source = skillRevision(index);
  if (!Array.isArray(table?.skills) || !table.skills.length || table.skills.length > 4096)
    throw Error('Invalid public skill table');

  const skills = new Map();
  for (const row of table.skills) {
    if (!row || typeof row.Id !== 'string' || typeof row.Name !== 'string') throw Error('Invalid public skill');
    if (/^hidden$/i.test(row.Id) || /^hidden$/i.test(row.Name)) continue;
    if (!/^[\w-]{1,128}$/.test(row.Id) || !isString(row.Name, 128) || skills.has(row.Id))
      throw Error('Invalid or duplicate public skill');
    const values = {};
    for (const field of fields) {
      if (!Object.hasOwn(row, field)) continue;
      if (!Number.isFinite(row[field])) throw Error('Invalid public numeric skill field');
      values[field] = row[field];
    }
    skills.set(row.Id, { name: row.Name, values });
  }
  if (!skills.size) throw Error('Empty public skill list');
  return { source, skills };
}

function compareSkillSnapshots(before, after) {
  const a = before.source, b = after.source;
  if (b.build < a.build || (b.build === a.build && b.hotfix < a.hotfix) ||
      b.updated <= a.updated || b.hash === a.hash)
    throw Error('Two distinct public revisions in chronological order are required');
  const ids = [...new Set([...before.skills.keys(), ...after.skills.keys()])].sort();
  const changes = ids.flatMap((id) => {
    const prev = before.skills.get(id), next = after.skills.get(id);
    if (!prev || !next) return [{ id, name: (next || prev).name, kind: next ? 'added' : 'removed' }];
    const changes = fields.flatMap((field) => {
      const first = prev.values[field], last = next.values[field];
      if (first === undefined || last === undefined || first === last) return [];
      return [{ field, before: first, after: last }];
    });
    return changes.length ? [{ id, name: next.name, kind: 'changed', changes }] : [];
  });
  const scope = a.build === b.build && a.patch === b.patch && b.hotfix === a.hotfix + 1
    ? 'adjacent-hotfix' : 'observed-range';
  return { schema: 1, source: 'Broken Oath public API', scope, before: a, after: b, changes };
}

module.exports = { fields, skillRevision, skillSnapshot, compareSkillSnapshots };
