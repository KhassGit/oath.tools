const { randomUUID } = require('node:crypto');

const clipboardReasons = {
  focus: ['focus', 'game_not_focused', 'unknown'],
  copy: ['capture', 'capture_failed', 'clipboard'],
  format: ['identify', 'clipboard_item_not_recognized', 'clipboard'],
};

function validItemExport(text) {
  if (
    typeof text !== 'string' ||
    text.length < 10 ||
    text.length > 4096 ||
    // eslint-disable-next-line no-control-regex -- reject control characters in opted-in exports.
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(text)
  )
    return false;
  const lines = text
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (
    lines.length < 2 ||
    lines.length > 80 ||
    lines.some((line) => line.length > 240) ||
    /(?:https?:\/\/|(?:^|\n)\s*(?:authorization|bearer|password|token|secret|api[-_ ]?key|cookie|set-cookie)\s*[:= ]|\b(?:gh[pousr]_|github_pat_|sk-(?:live|proj)-|AKIA)[a-zA-Z0-9_-]{10,}|\beyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\b|-----BEGIN [^-]+ KEY-----)/i.test(
      text,
    )
  )
    return false;
  const rarity = /^(?:Rarity\s*:\s*|[^\n]{1,120}\s*·\s*)(?:Normal|Magic|Rare|Unique)\b/i;
  return (
    lines.slice(1, 5).some((line) => rarity.test(line)) ||
    (lines.some((line) => /^-{4,}$/.test(line)) &&
      lines.some((line) => /^(?:Sockets:|Forge Potential\b)/i.test(line)))
  );
}
function gameItemExport(text) {
  return validItemExport(text) ? text : '';
}

function reportForScan(event, version, key = randomUUID()) {
  const { kind, reason, source: itemSource, base, rarity } = event;
  const [stage, code, source] =
    (kind === 'unreadable' &&
      Object.hasOwn(clipboardReasons, reason) &&
      clipboardReasons[reason]) ||
    (kind === 'unreadable'
      ? ['identify', 'item_not_recognized', itemSource === 'ocr' ? 'ocr' : 'unknown']
      : ['parse', 'item_details_unreadable', itemSource]);
  const evidence = {};
  if (typeof base === 'string' && /^[a-z0-9_]{1,80}$/.test(base)) evidence.base = base;
  if (['Normal', 'Magic', 'Rare', 'Unique'].includes(rarity)) evidence.rarity = rarity;
  const itemExport =
    reason === 'format' && source === 'clipboard' ? gameItemExport(event.export) : '';
  return { payload: { key, version, stage, reason: code, source }, evidence, itemExport };
}

async function submitScanReport(report, includeExport, heartbeatUrl, fetcher = fetch) {
  const evidence = { ...report.evidence };
  if (includeExport && report.itemExport) evidence.itemExport = report.itemExport;
  const response = await fetcher(new URL('/scan-report', heartbeatUrl), {
    method: 'POST',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...report.payload, evidence }),
    signal: AbortSignal.timeout(15000),
  });
  if (response.status !== 204) throw Error('Scan report was not accepted');
  return { ok: true };
}

module.exports = { gameItemExport, reportForScan, submitScanReport };
