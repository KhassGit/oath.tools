import assert from 'node:assert/strict';
import test from 'node:test';
import { gameItemExport, reportForScan, submitScanReport } from '../pricecheck/scanReport.cjs';

const itemExport = 'Ancestor Idol\r\nRarity: Magic · Grand Idol 2x2\r\n--------\r\n+5 to Strength';
const input = { kind: 'unreadable', reason: 'format', export: itemExport };

test('only an item-like export from this failed clipboard scan can be previewed', () => {
  const report = reportForScan(input, '1.4.229');
  assert.equal(report.payload.reason, 'clipboard_item_not_recognized');
  assert.equal(report.payload.source, 'clipboard');
  assert.equal(report.itemExport, itemExport);
  assert.equal(reportForScan({ ...input, reason: 'copy' }, '1.4.229').itemExport, '');
  assert.equal(gameItemExport('ordinary clipboard text\nbackup'), '');
  assert.equal(gameItemExport(itemExport + '\nPassword: example'), '');
});

test('retry uses the same ID; only explicit inclusion sends the export', async () => {
  const report = reportForScan(input, '1.4.229');
  const sent = [];
  const receive = (url, init) => {
    assert.equal(url.href, 'https://example.test/scan-report');
    assert.equal(init.redirect, 'error');
    sent.push(JSON.parse(init.body));
    return { status: 204 };
  };
  await submitScanReport(report, false, 'https://example.test/heartbeat', receive);
  await submitScanReport(report, true, 'https://example.test/heartbeat', receive);
  assert.equal(sent[0].key, sent[1].key);
  assert.deepEqual(sent[0].evidence, {});
  assert.deepEqual(sent[1].evidence, { itemExport });
  assert.equal(sent[1].id, undefined);
});

test('only a server receipt is reported as success', async () => {
  const report = reportForScan({ kind: 'unreadable', reason: 'focus' }, '1.4.229');
  await assert.rejects(
    submitScanReport(report, false, 'https://example.test/heartbeat', () => ({ status: 503 })),
    /not accepted/,
  );
});
test('unverified copy is not labeled an empty clipboard and has no export', () => {
  const report = reportForScan({ ...input, reason: 'copy' }, '1.4.231');
  assert.equal(report.payload.stage, 'capture');
  assert.equal(report.payload.reason, 'capture_failed');
  assert.equal(report.payload.source, 'clipboard');
  assert.equal(report.itemExport, '');
});
