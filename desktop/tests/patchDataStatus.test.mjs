import assert from 'node:assert/strict';
import test from 'node:test';
import { patchDataWithoutNotes } from '../guides/patchDataStatus.mjs';
import { mergePatchFeed } from '../guides/patchFeedClient.mjs';
import { patchNotes } from '../guides/patchNotes.mjs';

const data = { build: 103, label: '103', hotfix: 0, updated: '2026-12-05T13:40:00Z' };
const note = {
  id: 'patch-103',
  patch: 103,
  hotfix: 0,
  title: 'Patch 103',
  summary: 'Fixture summary',
  sections: [['Updates', ['Fixture article.']]],
};

test('new confirmed data is pending only until a matching or newer publication arrives', () => {
  const bundledBefore103 = patchNotes.filter(({ patch }) => patch < 103);
  const prior = mergePatchFeed(bundledBefore103, { patches: [] });
  assert.deepEqual(patchDataWithoutNotes(data, prior), {
    patch: 103,
    label: '103',
    hotfix: 0,
    cached: false,
  });
  const published = mergePatchFeed(prior, { patches: [note] });
  assert.equal(patchDataWithoutNotes(data, published), null);
  assert.equal(published.length, bundledBefore103.length + 1);
  assert.deepEqual(published.slice(0, bundledBefore103.length), bundledBefore103);
  assert.equal(patchDataWithoutNotes(data, patchNotes), null);
  assert.equal(
    patchDataWithoutNotes({ ...data, build: 102, label: '102', hotfix: 99 }, published),
    null,
  );
  assert.deepEqual(patchDataWithoutNotes({ ...data, hotfix: 1 }, published), {
    patch: 103,
    label: '103',
    hotfix: 1,
    cached: false,
  });
});

test('same release, missing/malformed source data and old bundled copy do not create pending notes', () => {
  for (const invalid of [
    null,
    { ...data, label: '<em>103</em>' },
    { ...data, updated: 'unverified' },
    { ...data, updated: 0 },
    { ...data, hotfix: -1 },
    { ...data, build: '103' },
    { ...data, build: 102, label: '102', hotfix: 1 },
  ])
    assert.equal(patchDataWithoutNotes(invalid, patchNotes), null);
});

test('a cached version with no article remains visible and is identified as saved', () => {
  const next = Math.max(...patchNotes.map(({ patch }) => patch)) + 1;
  assert.deepEqual(
    patchDataWithoutNotes({ ...data, build: next, label: String(next), cached: true }, patchNotes),
    {
      patch: next,
      label: String(next),
      hotfix: 0,
      cached: true,
    },
  );
  assert.equal(
    patchDataWithoutNotes({ ...data, build: 104, label: '104', cached: true }, patchNotes),
    null,
    'bundled Patch 104 no longer needs a waiting notice offline',
  );
});

test('version label need not equal the internal build and dotted labels are not guessed', () => {
  assert.deepEqual(patchDataWithoutNotes({ ...data, build: 109, label: '0.68.0' }, patchNotes), {
    patch: null,
    label: '0.68.0',
    hotfix: 0,
    cached: false,
  });
  assert.equal(
    patchDataWithoutNotes({ ...data, build: 109, label: '102', hotfix: 1 }, patchNotes),
    null,
  );
});
