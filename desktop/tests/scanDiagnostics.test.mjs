import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scanDiagnostics } from '../pricecheck/scanDiagnostics.mjs';

test('copies allowlisted stages and versions but neither clipboard text nor player data', () => {
  const result = scanDiagnostics(
    { reason: 'copy', detail: 'no-fresh-clipboard', catalogState: 'saved', export: 'private' },
    '1.4.252',
  );
  assert.match(result, /1[.]4[.]252/);
  assert.match(result, /Price Check: copy/);
  assert.match(result, /Stage: no-fresh-clipboard/);
  assert.match(result, /Catalog: saved/);
  assert.doesNotMatch(result, /private/);
});

test('rejects arbitrary content from unknown fields and version strings', () => {
  assert.equal(
    scanDiagnostics(
      { reason: 'player name', detail: 'clipboard text', catalogState: 'path' },
      'secret',
    ),
    'oath.tools unknown\nPrice Check: unknown\nStage: unknown\nCatalog: unknown',
  );
});
