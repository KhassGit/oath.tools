const { randomUUID } = require('node:crypto');

const id = /^[a-z][a-z0-9_]{0,79}$/;
const versionPattern = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const rarities = new Set(['Normal', 'Magic', 'Rare', 'Unique']);
const failures = {
  'item-format-unrecognized': ['identify', 'clipboard_item_not_recognized'],
  'clipboard-not-text': ['capture', 'empty_clipboard'],
  'no-fresh-clipboard': ['capture', 'empty_clipboard'],
  'foreground-lost': ['focus', 'game_not_focused'],
};

function scanReport(scan, version, key = randomUUID()) {
  if (
    !versionPattern.test(version) ||
    !['clipboard', 'ocr'].includes(scan?.source) ||
    !id.test(scan.base || '')
  )
    return null;
  const evidence = { base: scan.base };
  if (id.test(scan.uid || '')) evidence.unique = scan.uid;
  if (rarities.has(scan.rarity)) evidence.rarity = scan.rarity;
  if (evidence.unique && /^Emberforged /i.test(scan.title || '')) evidence.variant = 'emberforged';
  if (scan.olderRoll === true) evidence.olderRoll = true;
  const [stage, reason] = failures[scan.detail] || ['search', 'user_reported_result'];
  return { key, version, stage, reason, source: scan.source, evidence };
}

async function submitScanReport(payload, usageUrl, fetcher = fetch) {
  if (!payload) return 'needs-item';
  try {
    const endpoint = new URL('/scan-report', usageUrl);
    if (endpoint.protocol !== 'https:') return 'failed';
    const result = await fetcher(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      redirect: 'error',
      signal: AbortSignal.timeout(6000),
    });
    if (result.status === 204) return 'sent';
    if (result.status === 429) return 'limited';
  } catch {
    // Stay retryable without generating a new report key.
  }
  return 'failed';
}

module.exports = { scanReport, submitScanReport };
