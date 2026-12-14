import assert from 'node:assert/strict';
import { test } from 'node:test';

test('a budgeted archive read cannot cancel or remove an explicit pending read', async (t) => {
  const priorWindow = globalThis.window;
  globalThis.window = { oath: { leagueState: () => ({ current: {} }) } };
  t.after(() => {
    if (priorWindow === undefined) delete globalThis.window;
    else globalThis.window = priorWindow;
  });
  const { leagueFile } = await import('../leagueData.js');
  const response = { ok: true, json: async () => ({ heroes: [] }) };
  let releaseExplicit;
  let requests = 0;
  t.mock.method(globalThis, 'fetch', (_url, { signal }) => {
    requests++;
    if (requests === 1) return new Promise((resolve) => (releaseExplicit = resolve));
    if (requests === 2) {
      return new Promise((_resolve, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason), { once: true }),
      );
    }
    return Promise.resolve(response);
  });

  const url = 'https://example.test/first-immutable';
  const explicit = leagueFile(url, 1000);
  const controller = new AbortController();
  const budgeted = leagueFile(url, 1000, controller.signal);
  controller.abort();
  await assert.rejects(budgeted, { name: 'AbortError' });
  assert.equal(leagueFile(url, 1000), explicit);
  releaseExplicit(response);
  assert.deepEqual(await explicit, { heroes: [] });
  assert.equal(leagueFile(url, 1000, new AbortController().signal), explicit);
  assert.equal(requests, 2);

  const otherUrl = 'https://example.test/second-immutable';
  const usable = leagueFile(otherUrl, 1000, new AbortController().signal);
  assert.deepEqual(await usable, { heroes: [] });
  assert.equal(leagueFile(otherUrl, 1000), usable);
  assert.equal(requests, 3);
});
