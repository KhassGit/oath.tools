import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classRank, compareClassRanks, publishedCharacterName } from '../ladderIdentity.mjs';

test('class positions are the published ranks, independent of filters or global placement', () => {
  const rows = [
    { rank: 1, class: 'Warrior', class_rank: 9 },
    { rank: 2, class: 'Mage', class_rank: 3 },
    { rank: 3, class: 'Warrior' },
    { rank: 4, class: 'Warrior', class_rank: 3 },
  ];
  assert.deepEqual(rows.filter((row) => row.class === 'Warrior').map(classRank), [9, null, 3]);
  assert.deepEqual(
    [...rows].sort((a, b) => compareClassRanks(a, b, true)).map((h) => h.rank),
    [2, 4, 1, 3],
  );
  assert.deepEqual(
    [...rows].sort((a, b) => compareClassRanks(a, b, false)).map((h) => h.rank),
    [1, 2, 4, 3],
  );
  for (const rank of [undefined, null, 0, '2', -3, 0.1, Infinity]) {
    assert.equal(classRank({ class_rank: rank }), null);
  }
});

test('missing character names are not inferred from identifiers or other fields', () => {
  assert.equal(publishedCharacterName({ hero: 'abc', account: 'ignored', name: '  ' }), '');
  assert.equal(publishedCharacterName({ hero: 'abc', name: 13 }), '');
  assert.equal(publishedCharacterName({ hero: 'abc', name: ' Named Hero  ' }), 'Named Hero');
});
