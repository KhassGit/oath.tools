const assert = require('node:assert/strict');
const test = require('node:test');
const { formatPageLink } = require('../personal/pageLinks.cjs');
const { hasBuildLink, shouldRunStartupUpdate } = require('../personal/startupLaunch.cjs');

test('packaged startup recognizes public routes without swallowing them in an updater restart', () => {
  const page = formatPageLink({ section: 'guides', mode: 'database', id: 'blade_vortex' });
  assert.equal(hasBuildLink(['oath.tools.exe', page]), true);
  assert.equal(
    shouldRunStartupUpdate({
      args: ['oath.tools.exe', page],
      platform: 'win32',
      isPackaged: true,
    }),
    false,
  );
});
