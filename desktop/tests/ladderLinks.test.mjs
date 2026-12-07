import test from 'node:test';
import assert from 'node:assert/strict';
import links from '../personal/ladderLinks.cjs';
import bridge from '../../share-site/open.js';

const latest = { league: 'am2-sc-trade', hero: 'c7c8bf945771b2bb' };
const archived = {
  ...latest,
  snapshot: '820bcf2c6f8b3e8cd7a26d152b510857b78e4041',
  time: '2026-12-06T18:18:01.155Z',
};

test('HTTPS handoff round-trips the exact Ladder archive and Latest separately', () => {
  for (const input of [latest, archived, { ...archived, time: '2026-12-06T18:18:01+00:00' }]) {
    const share = new URL(links.formatSharedLadderLink(input));
    assert.equal(share.href.startsWith('https://khassgit.github.io/oath.tools/#'), true);
    assert.deepEqual(links.parseSharedLadderLink(bridge.appLink(share.hash)), input);
  }
});

test('rejects partial, duplicate, private and non-Ladder routes', () => {
  const exact = bridge.appLink(new URL(links.formatSharedLadderLink(archived)).hash);
  for (const bad of [exact + '&hero=aaaaaaaaaaaaaaaa', exact + '&path=local', exact + '#oops']) {
    assert.equal(links.parseSharedLadderLink(bad), null);
  }
  assert.equal(links.formatSharedLadderLink({ ...latest, league: 'my-private-league' }), null);
  assert.equal(links.formatSharedLadderLink({ ...latest, snapshot: archived.snapshot }), null);
  assert.equal(links.formatSharedLadderLink({ ...latest, time: archived.time }), null);
  assert.equal(
    links.parseSharedLadderLink('oathtools://build/am2-sc-trade/c7c8bf945771b2bb'),
    null,
  );
});
