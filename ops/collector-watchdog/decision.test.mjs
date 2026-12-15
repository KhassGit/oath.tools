import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backupDecision } from './decision.mjs';

const now=Date.parse('2026-12-06T07:01:00Z');
const states=['am2-sc-trade','am2-hc-trade'].map(league=>({league,state:{
  schema:1,league,status:'published',attemptAt:'2026-12-06T06:35:02Z',notBefore:'2026-12-06T06:40:02Z',
}}));
const old = {now,states,runs:[{status:'completed',created_at:'2026-12-06T06:34:30Z'}]};
test('the verified delayed history would request one bounded backup', () => {
  assert.equal(backupDecision(old),'eligible');
  assert.equal(backupDecision({...old,lastClaim:now-1000}),'already-claimed');
});
test('never launch during another collector or Ladder job', () => {
  for (const status of ['queued','in_progress','waiting','pending','requested'])
    assert.equal(backupDecision({...old,runs:[{status}]}),'busy');
});
test('respect cooldown and avoid requests if official observations are unchanged', () => {
  const state=(updates)=>[{...states[0],state:{...states[0].state,...updates}},states[1]];
  assert.equal(backupDecision({...old,states:state({status:'source-http-429',notBefore:'2026-12-06T07:10:00Z'})}),'cooldown');
  const fresh=states.map(row=>({...row,state:{...row.state,status:'unchanged',attemptAt:'2026-12-06T06:54:02Z',notBefore:'2026-12-06T06:59:02Z'}}));
  assert.equal(backupDecision({...old,states:fresh}),'fresh');
  assert.equal(backupDecision({...old,runs:[{status:'completed',created_at:'2026-12-06T06:54:00Z'}]}),'recent-run');
});
test('missing state, wrong league and invalid timestamps fail closed', () => {
  assert.equal(backupDecision({...old,states:[{...states[0],state:null}]}),'unknown');
  assert.equal(backupDecision({...old,states:[{...states[0],league:'am2-hc-trade'}]}),'unknown');
  assert.equal(backupDecision({...old,runs:[{status:'completed',created_at:'unknown'}]}),'unknown');
});
