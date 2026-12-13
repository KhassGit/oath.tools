import test from 'node:test';
import assert from 'node:assert/strict';
import links from '../personal/ladderLinks.cjs';
import bridge from '../../share-site/open.js';
import {
  ladderLeagueChoices,
  ladderSnapshotChoice,
  resolveSharedLadder,
} from '../ladderArchive.mjs';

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

test('fresh v3-only directory opens the linked AM2 revision without the calendar or default', async () => {
  const options = ladderLeagueChoices([{ id: 'am3-sc-trade' }]);
  const savedHero = {
    hero: archived.hero,
    build: 'builds/am2-sc-trade/Mage/c7c8bf945771b2bb.json',
    profile_archive: 'fd79eb01aaaaec03bace6a33ec6dfe18db990abbe2c57eef40738792c6d40fac',
  };
  const expected = {
    revision: archived.snapshot,
    day: '2026-12-06',
    time: archived.time,
  };
  const calls = [];
  const readRankings = (league, capture) => {
    calls.push([league.id, capture]);
    return { time: archived.time, heroes: [savedHero] };
  };
  const result = await resolveSharedLadder(options, archived, readRankings);
  assert.deepEqual(calls, [[archived.league, expected]]);
  assert.notEqual(result.league.latestArchive.revision, archived.snapshot);
  assert.equal(
    ladderSnapshotChoice(result.league, [result.capture], result.capture.revision),
    result.capture,
  );
  assert.equal(result.found, savedHero);

  await assert.rejects(resolveSharedLadder(options, latest, readRankings), /League unavailable/);
  assert.equal(calls.length, 1, 'Latest must not open the saved AM2 default');
  await assert.rejects(
    resolveSharedLadder(options, { ...archived, league: 'am2-hc-trade' }, readRankings),
    /Archive league mismatch/,
  );
  await assert.rejects(
    resolveSharedLadder(options, { ...archived, hero: 'aaaaaaaaaaaaaaaa' }, readRankings),
    /Hero unavailable/,
  );
  await assert.rejects(
    resolveSharedLadder(options, archived, () => ({
      time: archived.time,
      heroes: [{ ...savedHero, profile_archive: null }],
    })),
    /Exact profile unavailable/,
  );
});
