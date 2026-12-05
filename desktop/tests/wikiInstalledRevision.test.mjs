import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import wiki from '../wiki-data.cjs';

const scanner = fileURLToPath(new URL('../../scanner', import.meta.url));

function pythonRevision(root, cwd) {
  // Isolate only game installation discovery; revision reads real files.
  return execFileSync(
    'python',
    [
      '-c',
      'import sys, types; from pathlib import Path; ' +
        'sys.modules["catalog"] = types.ModuleType("catalog"); ' +
        'sys.path.insert(0, sys.argv[1]); ' +
        'from wiki_data import revision; print(revision(Path(sys.argv[2])))',
      scanner,
      root,
    ],
    { cwd, encoding: 'utf8' },
  ).trim();
}

async function fixture(t) {
  const parent = await fs.mkdtemp(path.join(os.tmpdir(), 'oath-wiki-revision-'));
  t.after(() => fs.rm(parent, { recursive: true, force: true }));
  const root = path.join(parent, 'Data');
  await fs.mkdir(root);
  for (const name of [
    'Gameplay/nested/é.JSON',
    'Items/old.json',
    'Items/_new.json',
    'Items/nope.txt',
    '../Binaries/Win64/BrokenOath-Win64-Shipping.exe',
  ]) {
    const file = path.join(root, name);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, name);
  }
  return { parent, root };
}

test('Python and Node hash the same real tree with canonical paths; edits and deletions change it', async (t) => {
  const { parent, root } = await fixture(t);
  const original = pythonRevision('Data', parent);
  assert.equal(await wiki.installedRevision(root), original);
  const item = path.join(root, 'Items/old.json');
  const data = await fs.stat(item);
  await fs.utimes(item, data.atime, new Date(data.mtimeMs + 1000));
  const edited = pythonRevision(root);
  assert.notEqual(edited, original);
  assert.equal(await wiki.installedRevision(root), edited);
  await fs.unlink(item);
  assert.notEqual(await wiki.installedRevision(root), edited);
  assert.equal(await wiki.installedRevision(root), pythonRevision(root));
});

test('installed Wiki trusts a tagged revision before the first local stat, but checks it on focus', async (t) => {
  const { parent, root } = await fixture(t);
  const revision = pythonRevision(root);
  const moved = path.join(parent, 'NotAvailableYet');
  await fs.rename(root, moved);
  const handlers = {};
  wiki.registerWikiData({ handle: (name, action) => (handlers[name] = action) }, parent, null, {
    readInstalled: async () => ({
      stdout: JSON.stringify({
        root,
        revision,
        revisionSchema: 'file-metadata-v1',
        inputDigest: 'verified-content-digest',
      }),
    }),
  });
  assert.deepEqual(await handlers['installed-wiki-data'](), {
    revision,
    inputDigest: 'verified-content-digest',
  });
  await fs.rename(moved, root);
  assert.equal(await handlers['wiki-patch-changed'](), false);
  await fs.writeFile(path.join(root, 'Items/new.json'), '{}');
  assert.equal(await handlers['wiki-patch-changed'](), true);
});

test('missing or unknown revision schema uses a local baseline', async (t) => {
  const { parent, root } = await fixture(t);
  const handlers = {};
  wiki.registerWikiData({ handle: (name, action) => (handlers[name] = action) }, parent, null, {
    readInstalled: async () => ({
      stdout: JSON.stringify({
        root,
        revision: '0'.repeat(64),
        revisionSchema: 'unknown',
      }),
    }),
  });
  await handlers['installed-wiki-data']();
  assert.equal(await handlers['wiki-patch-changed'](), false);
  await fs.unlink(path.join(root, 'Items/old.json'));
  assert.equal(await handlers['wiki-patch-changed'](), true);
});
