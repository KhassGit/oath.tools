import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scanReportFeedback } from '../pricecheck/scanReportFeedback.mjs';

test('a report without an item gets guidance without sending anything', async () => {
  assert.equal(await scanReportFeedback('', () => assert.fail('unexpected upload')), 'needs-item');
});

test('server acknowledgement, rate limit and invalid reply have distinct outcomes', async () => {
  for (const outcome of ['sent', 'limited', 'needs-item', 'failed']) {
    assert.equal(await scanReportFeedback('one-scan', () => outcome), outcome);
  }
  assert.equal(await scanReportFeedback('one-scan', () => undefined), 'failed');
  assert.equal(
    await scanReportFeedback('one-scan', () => {
      throw new Error('IPC closed');
    }),
    'failed',
  );
});

test('a stuck IPC call clears pending state and can retry the same scan key', async () => {
  const keys = [];
  const stalled = (key) => {
    keys.push(key);
    return new Promise(() => {});
  };
  assert.equal(await scanReportFeedback('one-scan', stalled, 5), 'unconfirmed');
  assert.equal(
    await scanReportFeedback('one-scan', (key) => {
      keys.push(key);
      return 'sent';
    }),
    'sent',
  );
  assert.deepEqual(keys, ['one-scan', 'one-scan']);
});
