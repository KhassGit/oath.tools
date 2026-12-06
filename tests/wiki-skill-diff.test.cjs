const { test } = require('node:test');
const assert = require('node:assert/strict');
const { skillSnapshot, compareSkillSnapshots } = require('../scripts/wiki-skill-diff.cjs');

const index = (hotfix, updated, hash, game_build = 102) => ({
  schema: 2, game_build, hotfix, game_data_updated_at: updated, patch: String(game_build),
  files: ['skills.json'], data_hash: hash, build_pending: false,
});
const a = index(0,'2026-12-04T15:00:00Z','0123456789abcdef');
const b = index(1,'2026-12-04T16:17:59Z','abcdef0123456789');
const make = (header, ...skills) => skillSnapshot(header, { skills });
const row = (Id, Effectiveness, extras = {}) => ({ Id, Name: Id, Effectiveness, ...extras });

test('same-build hotfix requires two actual revisions and keeps both revision identities', () => {
  const before = make(a, row('power_shot',6.3196),row('split_shot',5.971,{EffectivenessEarly:2.4}));
  const after = make(b, row('split_shot',11.4637,{EffectivenessEarly:2}),row('power_shot',10.1114));
  const result = compareSkillSnapshots(before,after);
  assert.deepEqual(result.changes.map(x=>x.changes),[
    [{ field:'Effectiveness',before:6.3196,after:10.1114 }],
    [{ field:'Effectiveness',before:5.971,after:11.4637 },{ field:'EffectivenessEarly',before:2.4,after:2 }],
  ]);
  assert.equal(result.scope,'adjacent-hotfix');
  assert.equal(result.before.hotfix,0);
  assert.equal(result.after.hotfix,1);
  assert.throws(()=>compareSkillSnapshots(after,after),/Two distinct/);
  assert.throws(()=>compareSkillSnapshots(after,before),/Two distinct/);
});

test('removed/added skills, missing fields and unapproved source fields are distinct', () => {
  const before=make(a,row('same',1,{ Description:'notes-only', Secret:'IGNORE' }),row('removed',2));
  const after=make(b,row('added',3),row('same',1,{ ManaCost:7, Description:'new text', Secret:'IGNORE' }));
  const r=compareSkillSnapshots(before,after);
  assert.deepEqual(r.changes,[
    {id:'added',name:'added',kind:'added'}, {id:'removed',name:'removed',kind:'removed'},
  ]);
  assert.doesNotMatch(JSON.stringify(r),/IGNORE|notes-only|new text/);
  assert.throws(()=>make({...a,build_pending:true},row('same',1)),/pending/);
  assert.throws(()=>make(a,row('same',1),row('same',1)),/duplicate/);
});

test('capture insists on the exact build and same index before and after the table', async () => {
  const { captureSkillSnapshot } = require('../scripts/compare-public-skills.cjs');
  const files = ['/v1/static/b102/index.json', '/v1/static/b102/skills.json'];
  const buildPaths = new URL('https://api.playbrokenoath.com');
  let reads = 0;
  const fetcher = async (target, options) => {
    const url = new URL(target);
    assert.equal(url.origin, buildPaths.origin);
    assert.ok(files.includes(url.pathname));
    assert.equal(options.redirect, 'error');
    assert.equal(options.credentials, 'omit');
    return Response.json(url.pathname === files[0] ? (reads++ ? b : a) : { skills: [row('fixture', 1)] });
  };
  await assert.rejects(captureSkillSnapshot(102, fetcher), /revision changed/);
  await assert.rejects(captureSkillSnapshot('https://example.test/', fetcher), /verified build/);
  await assert.rejects(captureSkillSnapshot(102, async () => Response.json({ ...a, game_build: 101 })), /Wrong source build/);
});

test('rejects stale or newer skill files even if both CDN index reads agree', async () => {
  const { captureSkillSnapshot } = require('../scripts/compare-public-skills.cjs');
  const indexDate = 'Fri, 04 Dec 2026 16:19:17 GMT';
  const reply = (tableDate) => async (target) => new URL(target).pathname.endsWith('/skills.json')
    ? Response.json({ skills: [row('fixture', 1)] }, tableDate ? { headers: { 'Last-Modified': tableDate } } : {})
    : Response.json(b, { headers: { 'Last-Modified': indexDate } });
  await assert.rejects(captureSkillSnapshot('current', reply('Fri, 04 Dec 2026 15:59:00 GMT')), /publication window/);
  await assert.rejects(captureSkillSnapshot('current', reply('Fri, 04 Dec 2026 16:20:00 GMT')), /publication window/);
  await assert.rejects(captureSkillSnapshot('current', reply()), /publication window/);
  assert.equal((await captureSkillSnapshot('current', reply('Fri, 04 Dec 2026 16:18:34 GMT'))).source.hotfix, 1);
});
