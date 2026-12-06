import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gameSearchRequest } from '../pricecheck/staleMarketSearch.mjs';
import { scanDiagnostics, scanIssueDraft } from '../pricecheck/scanDiagnostics.mjs';

test('a stale catalog only permits a named manual search, never old modifier filters or auto submit', () => {
  const input = { name: 'Oathkeeper Plate', mods: 'Life 100+', unsupported: [] };
  assert.deepEqual(gameSearchRequest(input, false), { ...input, submit: true });
  const result = gameSearchRequest(input, true);
  assert.equal(result.name, input.name);
  assert.equal(result.mods, '');
  assert.equal(result.submit, false);
  assert.equal(result.unsupported.length, 1);
  assert.equal(gameSearchRequest({ ...input, name: '' }, true).name, '');
});

test('the bug button draft includes failure stage, version and catalog state without the clipboard', () => {
  const diagnostics = scanDiagnostics(
    {
      reason: 'format',
      detail: 'item-format-unrecognized',
      catalogState: 'saved',
      export: 'private clipboard',
    },
    '1.4.253',
  );
  const draft = scanIssueDraft({ diagnostics }, '');
  assert.match(draft.body, /oath.tools 1[.]4[.]253/);
  assert.match(draft.body, /Stage: item-format-unrecognized/);
  assert.match(draft.body, /Catalog: saved/);
  assert.doesNotMatch(draft.body, /private clipboard/);
});
