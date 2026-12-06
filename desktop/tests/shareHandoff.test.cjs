const test = require('node:test');
const assert = require('node:assert/strict');
const { appLink } = require('../../share-site/open.js');

test('HTTPS handoff keeps the original navigation route and refuses unrelated targets', () => {
  const valid = 'oathtools://view/guides?id=blade_vortex&mode=database';
  const fragment = '#' + encodeURIComponent(valid);
  assert.equal(appLink(fragment), valid);
  for (const value of [
    '',
    '#%zz',
    '#' + encodeURIComponent('https://example.test/'),
    '#' + encodeURIComponent('oathtools://view/settings'),
    '#' + encodeURIComponent(valid + '#fragment'),
    '#' + encodeURIComponent(valid + '\n'),
    '#' + 'x'.repeat(3072),
  ])
    assert.equal(appLink(value), null);
});
