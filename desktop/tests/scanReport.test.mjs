import test from 'node:test';
import assert from 'node:assert/strict';
import report from '../personal/scanReport.cjs';

const key = '6b3efb90-aef6-4fef-a62f-173aaa11f09b';
const ring = {
  source: 'clipboard',
  base: 'cinderstone_ring',
  uid: 'u200_pyreheart_signet',
  rarity: 'Unique',
  title: 'Emberforged Pyreheart Signet',
  olderRoll: true,
  text: 'do not transmit clipboard',
  export: 'do not transmit export',
  player: 'do not transmit player',
  rows: [{ seller: 'do not transmit seller' }],
};
const endpoint = 'https://receiver.example/heartbeat';

test('report keeps exact item and variant without exporting clipboard, rolls, or identity', () => {
  assert.deepEqual(report.scanReport(ring, '1.4.257', key), {
    key,
    version: '1.4.257',
    stage: 'search',
    reason: 'user_reported_result',
    source: 'clipboard',
    evidence: {
      base: 'cinderstone_ring',
      unique: 'u200_pyreheart_signet',
      rarity: 'Unique',
      variant: 'emberforged',
      olderRoll: true,
    },
  });
});

test('an OCR-identified format failure reports the category and not the malformed text', () => {
  const payload = report.scanReport(
    { ...ring, source: 'ocr', detail: 'item-format-unrecognized' },
    '1.4.257',
    key,
  );
  assert.equal(payload.stage, 'identify');
  assert.equal(payload.reason, 'clipboard_item_not_recognized');
  assert.equal(payload.evidence.unique, 'u200_pyreheart_signet');
  assert.doesNotMatch(JSON.stringify(payload), /do not transmit/);
});

test('missing item and non-scanned views do not send a report', async () => {
  assert.equal(report.scanReport({ reason: 'copy' }, '1.4.257'), null);
  assert.equal(report.scanReport({ ...ring, source: 'trade' }, '1.4.257'), null);
  assert.equal(
    await report.submitScanReport(null, endpoint, () => assert.fail('sent a blank report')),
    'needs-item',
  );
});

test('network paths require an explicit receipt and reuse the payload on retry', async () => {
  const payload = report.scanReport(ring, '1.4.257', key);
  for (const [status, expected] of [
    [404, 'failed'],
    [429, 'limited'],
    [200, 'failed'],
    [204, 'sent'],
  ]) {
    const actual = await report.submitScanReport(payload, endpoint, async (url, options) => {
      assert.equal(url.href, 'https://receiver.example/scan-report');
      assert.equal(options.redirect, 'error');
      assert.deepEqual(JSON.parse(options.body), payload);
      return { status };
    });
    assert.equal(actual, expected);
  }
  assert.equal(
    await report.submitScanReport(payload, endpoint, async () => {
      throw Error('offline');
    }),
    'failed',
  );
});

test('a report cannot leave over an insecure receiver URL', async () => {
  const payload = report.scanReport(ring, '1.4.257', key);
  let contacted = false;
  const result = await report.submitScanReport(payload, 'http://receiver.example/heartbeat', () => {
    contacted = true;
    return { status: 204 };
  });
  assert.equal(result, 'failed');
  assert.equal(contacted, false);
});
