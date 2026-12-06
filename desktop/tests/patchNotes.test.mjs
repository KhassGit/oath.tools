import assert from 'node:assert/strict';
import test from 'node:test';
import { categories, findGuides, translate } from '../guides/catalog.mjs';
import { patchKind } from '../guides/patchChangeExplorer.mjs';
import {
  latestPatchNoteId,
  patchNoteFor,
  patchNotes,
  sortPatchHistory,
} from '../guides/patchNotes.mjs';

test('patch history sorts numerically by patch and hotfix, independent of input and labels', () => {
  const fixtures = [
    { id: '102.2', patch: 102, hotfix: 2 },
    { id: '99.12', patch: 99, hotfix: 12 },
    { id: '102.10', patch: 102, hotfix: 10 },
    { id: '103', patch: 103, hotfix: 0 },
    { id: '102', patch: 102, hotfix: 0 },
  ];
  assert.deepEqual(
    sortPatchHistory(fixtures).map((row) => row.id),
    ['103', '102.10', '102.2', '102', '99.12'],
  );
  assert.equal(fixtures[0].id, '102.2');
  assert.equal(latestPatchNoteId, 'patch-104');
});

test('patch notes are separate, versioned and searchable offline', () => {
  const [newest, previous, hotfix, base] = patchNotes;
  assert.equal(translate(categories.patchNotes, 'en'), 'Patch Notes');
  assert.match(newest.title, /Patch 104/);
  assert.match(previous.title, /Patch 103/);
  assert.match(newest.sourceLabel, /developer announcement/);
  assert.equal(findGuides(patchNotes, 'patchNotes', '', 'Cast on Crit')[0], newest);
  assert.match(translate(newest.sections[0][1][0], 'ru'), /72%/);
  assert.equal(findGuides(patchNotes, 'patchNotes', '', 'Inscribed Quartz')[0], newest);
  assert.match(newest.sourceLabel, /27176346/);
  assert.deepEqual(
    newest.sections.map(([heading]) => patchKind(heading)),
    ['buff', 'change', 'nerf', 'change', 'fix'],
  );
  assert.match(hotfix.title, /Patch 102 · Hotfix 1/);
  assert.match(base.title, /Patch 102 · Online reset/);
  assert.deepEqual(findGuides(patchNotes, 'patchNotes', '', ''), patchNotes);
  assert.equal(findGuides(patchNotes, '', '', 'Game patch')[0], base);
  assert.equal(findGuides(patchNotes, '', '', 'Cogfall Yards')[0], base);
  assert.equal(findGuides(patchNotes, '', '', 'Split Shot')[0], hotfix);
  for (const note of [hotfix, base]) {
    for (const text of [note.title, note.summary, ...note.sections.flat(2)])
      assert.equal(text.split('|').filter(Boolean).length, 4);
  }
  assert.match(base.keys, /12–14% in the patch notes, 30–35% in the catalog/);
  assert.match(base.keys, /Actual in-game rolls are unconfirmed/);
  assert.match(base.keys, /catch-up XP was removed/);
  assert.match(hotfix.keys, /Clearing RL 79 unlocks the Riven Atlas/);
  assert.doesNotMatch(base.keys, /Clearing RL 79 unlocks the Riven Atlas/);
});

test('legacy Game patch bookmarks reach the base patch, not an installed ID dump', () => {
  assert.equal(patchNoteFor({ category: 'codex', id: 'patch' }), patchNotes[3]);
  assert.equal(patchNoteFor({ category: 'patchNotes', id: 'patch-102-hotfix-1' }), patchNotes[2]);
  assert.equal(patchNoteFor({ category: 'codex', id: 'patch-102-hotfix-1' }), undefined);
  assert.equal(patchNoteFor({ category: 'gems', id: 'patch' }), undefined);
});
