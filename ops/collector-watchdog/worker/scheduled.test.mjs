import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import { tick } from './scheduled.mjs';
import { githubClient, makeAppJwt } from './github.mjs';

const timestamp = Date.parse('2026-12-06T07:02:00Z');
const now = () => timestamp;
const env = {MARKET_LEAGUES:'am2-sc-trade,am2-hc-trade'};
function harness({ race = false, claimed = true } = {}) {
  const calls = [];
  const lease = {async lastClaim(){return null;},async claim(){calls.push('claim');return claimed;}};
  const client = {
    async head(){return 'a'.repeat(40);},
    async status(_revision,league){return {schema:1,league,attemptAt:'2026-12-06T06:35:02Z',notBefore:'2026-12-06T06:40:02Z'};},
    async runs(name, token){calls.push([name,!!token]);return token && race && name==='ladder.yml' ? [{status:'queued'}] : [];},
    async installationToken(){calls.push('token');return 'app-token';},
    async dispatchMarket(token){assert.equal(token,'app-token');calls.push('dispatch');},
  };
  return {lease,client,calls};
}
test('dry run is read-only and never requests a token', async () => {
  const h=harness();
  assert.equal(await tick(env,h.lease,{client:h.client,now}),'would-dispatch');
  assert.deepEqual(h.calls,[['market.yml',false],['ladder.yml',false]]);
});
test('concurrency and duplicate suppression recheck the backlog at dispatch time', async () => {
  const enable={...env,ENABLE_DISPATCH:'true'};
  const busy=harness({race:true}), duplicate=harness({claimed:false}), ready=harness();
  assert.equal(await tick(enable,busy.lease,{client:busy.client,now}),'busy');
  assert(!busy.calls.includes('dispatch'));
  assert.equal(await tick(enable,duplicate.lease,{client:duplicate.client,now}),'already-claimed');
  assert(!duplicate.calls.includes('token'));
  assert.equal(await tick(enable,ready.lease,{client:ready.client,now}),'dispatched');
  assert.deepEqual(ready.calls.slice(2),['claim','token',['market.yml',true],['ladder.yml',true],'dispatch']);
});
test('dispatch cannot be redirected or target another workflow', async () => {
  const history=[];
  const client=githubClient(async (url, opts)=>{history.push([url,opts]);return new Response(null,{status:204});});
  await assert.rejects(client.runs('other.yml'),/workflow-name/);
  await assert.rejects(client.dispatchMarket(null),/app-token-required/);
  await client.dispatchMarket('token');
  assert.equal(history.length,1);
  assert.match(history[0][0],/^https:\/\/api\.github\.com\/repos\/KhassGit\/oath\.tools\/actions\/workflows\/market\.yml\/dispatches$/);
  assert.equal(history[0][1].redirect,'error');
  assert.deepEqual(JSON.parse(history[0][1].body),{ref:'main'});
});
test('GitHub-issued RSA PEM is imported and signs short-lived claims', async () => {
  const {privateKey, publicKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs1',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
  const jwt=await makeAppJwt('1234',privateKey,timestamp);
  const [header,payload,signature]=jwt.split('.');
  assert.equal(JSON.parse(Buffer.from(header,'base64url')).alg,'RS256');
  const claims=JSON.parse(Buffer.from(payload,'base64url'));
  assert.equal(claims.iss,'1234');
  assert(claims.exp-claims.iat < 600);
  assert(verify('RSA-SHA256',Buffer.from(header+'.'+payload),publicKey,Buffer.from(signature,'base64url')));
});
