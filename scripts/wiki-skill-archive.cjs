// Store only the validated comparison projection, never the API response.
const { createHash, randomUUID } = require('node:crypto');
const { link, mkdir, open, readdir, unlink, writeFile } = require('node:fs/promises');
const { join } = require('node:path');
const { fields, skillSnapshot, compareSkillSnapshots } = require('./wiki-skill-diff.cjs');

const maxBytes = 2 * 1024 * 1024;
const filename = /^\d{17}-[a-f0-9]{64}\.json$/;

function encode(snapshot) {
  const { build, patch, hotfix, updated, hash } = snapshot.source;
  const skills = [...snapshot.skills.keys()].sort().map((id) => {
    const { name, values } = snapshot.skills.get(id);
    return { Id: id, Name: name, ...Object.fromEntries(fields.filter((field) => Object.hasOwn(values, field)).map((field) => [field, values[field]])) };
  });
  const result = JSON.stringify({ schema: 1, source: { build, patch, hotfix, updated, hash }, skills }) + '\n';
  if (Buffer.byteLength(result) > maxBytes) throw Error('Skill snapshot exceeds archive limit');
  return result;
}

function decode(bytes) {
  const { schema, source: { build, patch, hotfix, updated, hash }, skills } = JSON.parse(bytes);
  if (schema !== 1) throw Error('Invalid skill snapshot archive schema');
  const snapshot = skillSnapshot({
    schema: 2, game_build: build, patch, hotfix, game_data_updated_at: updated, data_hash: hash,
    files: ['skills.json'], build_pending: false,
  }, { skills });
  if (encode(snapshot) !== bytes) throw Error('Invalid or non-canonical skill snapshot archive');
  return snapshot;
}

function archiveName(snapshot, bytes) {
  return snapshot.source.updated.replace(/\D/g, '') + '-' + createHash('sha256').update(bytes).digest('hex') + '.json';
}

async function latest(directory) {
  const names = (await readdir(directory)).filter((name) => filename.test(name)).sort();
  const newest = names.at(-1);
  if (!newest) return null;
  if (names.at(-2)?.slice(0, 17) === newest.slice(0, 17)) throw Error('Conflicting newest skill revisions');
  const file = await open(join(directory, newest), 'r');
  try {
    const buffer = Buffer.alloc(maxBytes + 1);
    let offset = 0;
    while (offset < buffer.length) {
      const { bytesRead } = await file.read(buffer, offset, buffer.length - offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    if (offset > maxBytes) throw Error('Skill snapshot exceeds archive limit');
    const bytes = buffer.toString('utf8', 0, offset);
    const snapshot = decode(bytes);
    if (archiveName(snapshot, bytes) !== newest) throw Error('Skill snapshot archive digest mismatch');
    return { newest, snapshot };
  } finally { await file.close(); }
}

// One writer per directory. The caller serializes scheduled captures.
async function retainSkillRevision(directory, received) {
  const bytes = encode(received);
  const snapshot = decode(bytes);
  const name = archiveName(snapshot, bytes);
  await mkdir(directory, { recursive: true });
  const previous = await latest(directory);
  if (previous?.newest === name) return { status: 'unchanged', comparison: null };
  const comparison = previous ? compareSkillSnapshots(previous.snapshot, snapshot) : null;
  const temp = join(directory, '.' + randomUUID() + '.tmp');
  await writeFile(temp, bytes, { flag: 'wx' });
  try {
    // Atomically expose a complete new file, but never replace an existing revision.
    await link(temp, join(directory, name));
  } finally { await unlink(temp); }
  return { status: previous ? 'compared' : 'baseline', comparison };
}

module.exports = { retainSkillRevision, pollSkillRevision, encode, decode, archiveName };

async function pollSkillRevision(directory, fetcher = fetch) {
  await mkdir(directory, { recursive: true });
  const previous = await latest(directory);
  const { captureSkillSnapshot } = require('./compare-public-skills.cjs');
  const current = await captureSkillSnapshot('current', fetcher, previous?.snapshot.source);
  if (!current) return { status: 'unchanged', source: previous.snapshot.source, changes: null };
  const result = await retainSkillRevision(directory, current);
  return { status: result.status, source: current.source, changes: result.comparison?.changes.length ?? null };
}

if (require.main === module) (async () => {
  const [, , directory] = process.argv;
  if (!directory || process.argv.length !== 3)
    throw Error('Usage: node scripts/wiki-skill-archive.cjs <snapshot directory>');
  console.log(JSON.stringify(await pollSkillRevision(directory)));
})().catch((error) => { console.error(error.message); process.exitCode = 1; });
