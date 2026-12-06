import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildBoardQuery } from '../pricecheck/boardQuery.mjs';

const rule = (label, ids, rest = {}) => ({ label, ids, ...rest });
const and = (...rules) => ({ type: 'AND', rules });
test('uses complete native labels and documented minimum and tier operators', () => {
  const { terms, unsupported } = buildBoardQuery({
    statGroups: [
      and(
        rule('Localized name intentionally ignored', ['skill_level', 'riven95_skill_level']),
        rule('+X to maximum Life', ['life', 'life_large'], { min: '60' }),
        rule('X% to Fire Resistance', ['fire_res'], { tier: 1, exactTier: true }),
      ),
    ],
  });
  assert.equal(terms.join(', '), 'Level of all Skill Gems, Life 60+, Fire Resistance T1');
  assert.deepEqual(unsupported, []);
});

test('native minimum syntax also preserves an observed skill gem roll', () => {
  const { terms } = buildBoardQuery({
    statGroups: [and(rule('Skill gems', ['skill_level'], { min: 2 }))],
  });
  assert.deepEqual(terms, ['Level of all Skill Gems 2+']);
});

test('unsupported scopes and ranges are visible; unresolved labels are never guessed', () => {
  const output = buildBoardQuery({
    conditions: ['Sockets = 4'],
    statGroups: [
      and(
        rule('All too similar', ['skill_level', 'life']),
        rule('Life range', ['life'], { min: 60, max: 80 }),
        rule('Fire threshold', ['fire_res'], { tier: 2 }),
        rule('Fire truncated', ['fire'], { min: 9 }),
        rule('Disabled', ['life'], { disabled: true }),
      ),
      { type: 'WEIGHTED SUM', rules: [rule('Life', ['life'])] },
    ],
  });
  assert.deepEqual(output.terms, ['Life 60+']);
  assert.deepEqual(output.unsupported, [
    'Sockets = 4',
    'All too similar',
    'Life range ≥ 60 ≤ 80',
    'Fire threshold T2',
    'Fire truncated ≥ 9',
    'WEIGHTED SUM: Life',
  ]);
});

test('adapts required count and bounded scalar and socket filters without claiming exactness', () => {
  const r = buildBoardQuery({
    sockets: 4,
    statGroups: [
      {
        type: 'COUNT',
        min: 2,
        max: '',
        rules: [
          rule('Life range', ['life'], { min: 60, max: 80 }),
          rule('Fire Resistance', ['fire_res'], { tier: 1, exactTier: true }),
        ],
      },
      {
        type: 'COUNT',
        min: 1,
        max: '',
        rules: [rule('Life', ['life']), rule('Fire', ['fire_res'])],
      },
    ],
  });
  assert.deepEqual(r.terms, ['Sockets 4+', 'Life 60+', 'Fire Resistance T1']);
  assert.ok(r.unsupported.includes('Sockets = 4'));
  assert.ok(r.unsupported.some((s) => s.includes('Life range') && s.includes('80')));
  assert.ok(r.unsupported.includes('COUNT: Life, Fire'));
});

test('never substitutes an unverified Armour minimum or T0 roll with a similar native term', () => {
  const { terms, unsupported } = buildBoardQuery({
    statGroups: [
      and(
        rule('Armour', ['armour_local_small'], { min: 335 }),
        rule('Riven Armour', ['riven95_armour_local_small'], {
          min: 335,
          tier: 0,
          exactTier: true,
        }),
        rule('Fire Resistance', ['fire_res'], { min: 29 }),
      ),
    ],
  });
  assert.deepEqual(terms, ['Fire Resistance 29+']);
  assert.equal(unsupported.length, 2);
  assert.match(unsupported[0], /^Armour .*335$/);
  assert.match(unsupported[1], /^Riven Armour .*335.*T0$/);
});
