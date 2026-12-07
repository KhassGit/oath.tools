import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dueSlot, ladderTick, publishedLadder } from './ladder.mjs';
import { githubClient } from './github.mjs';

const now = Date.parse('2026-12-07T16:12:00Z');
const previous = '2026-12-07T08:58:00Z';
const latest = '2026-12-07T16:08:00Z';
const sc = 'am2-sc-trade', hc = 'am2-hc-trade', nextSc = 'am3-sc-trade', nextHc = 'am3-hc-trade';
const utc = (ms) => new Date(ms).toISOString().replace('Z','+00:00');
const activeLeague = (id) => ({id,trade:true,starts_at:utc(now-60_000_000),ends_at:utc(now+60_000_000)});
const currentLeagues = [sc, hc].map(activeLeague);
const old = { created_at: '2026-12-07T09:04:00Z', status: 'completed', conclusion: 'success' };
function setup(overrides = {}) {
  let slot = null;
  let writes = 0, claims = 0, tokens = 0;
  let calls = [];
  const lease = {
    lastClaim: async () => slot,
    claimSlot: async (s) => { if (slot !== null && s <= slot) return false; slot = s; claims++; return true; },
  };
  const client = {
    head: async () => 'a'.repeat(40),
    runs: async (name) => name === 'ladder.yml' ? [old] : [],
    installationToken: async () => { tokens++; return 'mock'; },
    dispatchLadder: async () => { writes++; return 42; },
    ...overrides.client,
  };
  const fetcher = async (url) => {
    calls.push(url);
    if (url.includes('/version.json')) return Response.json({
      ladder_updated_at: latest, leagues: [sc, hc], ...overrides.official,
    });
    if (url.endsWith('leagues.json')) return Response.json({leagues:overrides.directory ?? currentLeagues});
    const path = new URL(url).pathname.split('/');
    const league = path.at(-1) === 'ladder.json' ? path.at(-2) : path.at(-1).replace(/\.json$/, '');
    if (url.includes('api.playbrokenoath.com'))
      return Response.json({ league, heroes: [], generated_at: overrides.bootstrapTime ?? latest });
    if (overrides.missing?.includes(league)) return new Response(null,{status:404});
    if (overrides.failStatus) return new Response(null,{status:overrides.failStatus});
    return Response.json({ league, heroes: [], time: overrides.times?.[league] ?? previous });
  };
  return {
    run: (mode = 'dispatch') => ladderTick({ LADDER_RESERVE_MODE: mode }, lease, client, { now: () => now, fetcher }),
    result: () => ({ slot, writes, claims, tokens, calls }),
    lease, client, fetcher,
  };
}

test('hourly slot waits 15 minutes past GitHub :55', () => {
  assert.equal(dueSlot(Date.parse('2026-12-07T16:09:59Z')), Date.parse('2026-12-07T14:55:00Z'));
  assert.equal(dueSlot(Date.parse('2026-12-07T16:10:00Z')), Date.parse('2026-12-07T15:55:00Z'));
});
test('off and observation make no dispatch, token or durable write', async () => {
  const x = setup();
  assert.equal(await x.run('off'), 'disabled');
  assert.equal(x.result().calls.length, 0);
  assert.equal(await x.run('observe'), 'would-dispatch');
  const { writes, claims, tokens } = x.result();
  assert.deepEqual([writes, claims, tokens], [0, 0, 0]);
});
test('parallel fallback ticks use a single atomic hourly claim', async () => {
  const x = setup({times:{[hc]:latest}});
  const results = await Promise.all([x.run(), x.run(), x.run()]);
  assert.deepEqual(results.map(r => r.status ?? r).sort(), ['already-claimed', 'already-claimed', 'dispatched']);
  assert.deepEqual(results.find(r => typeof r === 'object'), { status:'dispatched', slot:dueSlot(now), runId:42 });
  assert.equal(x.result().writes, 1);
  assert.equal(x.result().claims, 1);
});
test('fresh in both leagues means no token; already checked slot stops all fetches', async () => {
  const x = setup({times:{[sc]:latest,[hc]:latest}});
  assert.equal(await x.run(), 'fresh');
  assert.equal(x.result().tokens, 0);
  const oldCount = x.result().calls.length;
  assert.equal(await x.run(), 'already-claimed');
  assert.equal(x.result().calls.length, oldCount);
});
test('ongoing Market prevents writes, including a run which starts during recheck', async () => {
  for (const late of [false,true]) {
    const x = setup({ client: { runs: async (name, token) => name === 'market.yml' && (!late || token) ? [{status:'queued'}] : [] } });
    assert.equal(await x.run(), 'busy');
    assert.equal(x.result().claims, 0);
    assert.equal(x.result().writes, 0);
  }
});
test('unchanged official data is not an outage fixed by another run', async () => {
  const x = setup({ official: { ladder_updated_at: previous } });
  assert.equal(await x.run(), 'upstream-unchanged');
  assert.equal(x.result().tokens, 0);
});
test('official directory and version disagreeing fails closed', async () => {
  const x = setup({ official: { leagues: [hc] } });
  assert.equal(await x.run(), 'unknown-leagues');
  assert.equal(x.result().claims, 0);
});
test('lost dispatch response consumes the slot and is not retried', async () => {
  let attempts = 0;
  const x = setup({ client: { dispatchLadder: async () => { attempts++; throw Error('timeout'); } } });
  await assert.rejects(x.run(), /timeout/);
  assert.equal(await x.run(), 'already-claimed');
  assert.equal(attempts, 1);
});
test('ref movement fails closed before acquiring the hourly claim', async () => {
  let attempts = 0;
  const x = setup({ client: { head: async () => (++attempts < 2 ? 'a' : 'b').repeat(40) } });
  assert.equal(await x.run(), 'recheck-next-tick');
  assert.equal(x.result().claims, 0);
});
test('snapshot rejects cross-league content and malformed payload', async () => {
  await assert.rejects(publishedLadder(async () => Response.json({league:hc,heroes:[]}), 'a'.repeat(40), sc), /ladder-publication-shape/);
  await assert.rejects(publishedLadder(async () => Response.json({league:sc}), 'a'.repeat(40), sc), /ladder-publication-shape/);
});
test('Ladder write uses only the fixed repo, workflow and main branch', async () => {
  const requests = [];
  const client = githubClient(async (url, opts) => {
    requests.push([url,opts]); return Response.json({workflow_run_id:42,run_url:'https://example.invalid/'});
  });
  assert.equal(await client.dispatchLadder('dummy'),42);
  assert.equal(requests[0][0], 'https://api.github.com/repos/KhassGit/oath.tools/actions/workflows/ladder.yml/dispatches');
  assert.equal(requests[0][1].method, 'POST');
  assert.equal(requests[0][1].redirect, 'error');
  assert.deepEqual(JSON.parse(requests[0][1].body), { ref:'main', return_run_details:true });
});

test('no valid run receipt keeps the slot claimed and cannot lead to another dispatch', async () => {
  for (const response of [new Response(null,{status:204}), Response.json({workflow_run_id:-1}), new Response('bad json')]) {
    let count = 0;
    const client = githubClient(async () => { count++; return response; });
    const x = setup({ client: { dispatchLadder: client.dispatchLadder } });
    assert.deepEqual(await x.run(), { status:'dispatch-unconfirmed', slot:dueSlot(now) });
    assert.equal(await x.run(), 'already-claimed');
    assert.equal(count,1);
  }
});

test('overlap validates new trade ladders even with fresh old leagues', async () => {
  const x = setup({
    directory:[...currentLeagues,activeLeague(nextSc),activeLeague(nextHc),
      {...activeLeague('am3-sc-ssf'),trade:false}],
    official:{leagues:[sc,hc,nextSc,nextHc]},
    times:{[sc]:latest,[hc]:latest,[nextHc]:latest},
    missing:[nextSc],
  });
  assert.equal(await x.run('observe'),'would-dispatch');
  assert(x.result().calls.some(u=>u===`https://api.playbrokenoath.com/v1/ladder/${nextSc}.json`));
  assert(!x.result().calls.some(u=>u.includes('am3-sc-ssf')));
});
test('new league pair bootstraps after a complete rollover, including an empty official HC', async () => {
  const x=setup({
    directory:[...currentLeagues.map(r=>({...r,ends_at:utc(now)})),activeLeague(nextSc),activeLeague(nextHc)],
    official:{leagues:[sc,hc,nextSc,nextHc]},
    missing:[nextSc,nextHc],
  });
  assert.equal((await x.run()).status,'dispatched');
  assert(x.result().calls.every(u=>!u.includes('/am2-')));
  assert.equal(x.result().writes,1);
});
test('an unpublished standings generation is not ready for bootstrap', async () => {
  const x=setup({missing:[hc],bootstrapTime:previous});
  assert.equal(await x.run(),'bootstrap-upstream-unready');
  assert.equal(x.result().tokens,0);
});
test('403 and other read failures do not look like bootstrap', async () => {
  for (const failStatus of [403,429,503]) {
    const x=setup({failStatus});
    await assert.rejects(x.run(), new RegExp('ladder-source-'+failStatus));
    assert.equal(x.result().tokens,0);
  }
});
test('malformed active league identifiers are rejected before use in paths', async () => {
  const x=setup({directory:[activeLeague('../bad-sc-trade')]});
  assert.equal(await x.run(),'unknown-leagues');
  assert(x.result().calls.every(u=>!u.includes('bad-sc-trade')));
});
