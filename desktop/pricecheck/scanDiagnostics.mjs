const reasons = new Set(['focus', 'format', 'copy']);
const details = new Set([
  'foreground-lost',
  'modifier-held',
  'copy-hotkey-conflict',
  'no-fresh-clipboard',
  'clipboard-owner-mismatch',
  'clipboard-not-text',
  'clipboard-unreadable',
  'item-format-unrecognized',
]);
const catalogStates = new Set(['installed', 'saved', 'unavailable']);

export function scanDiagnostics(data, version) {
  return [
    'oath.tools ' + (/^\d+\.\d+\.\d+$/.test(version) ? version : 'unknown'),
    'Price Check: ' + (reasons.has(data?.reason) ? data.reason : 'unknown'),
    'Stage: ' + (details.has(data?.detail) ? data.detail : 'unknown'),
    'Catalog: ' + (catalogStates.has(data?.catalogState) ? data.catalogState : 'unknown'),
  ].join('\n');
}

export function scanIssueDraft(scan, expected) {
  const title = String(scan?.title || expected || 'Unrecognized item')
    .trim()
    .slice(0, 90);
  const detected = String(scan?.title || 'Unrecognized').slice(0, 240);
  const base = String(scan?.base || '—').slice(0, 120);
  const reason = scan?.diagnostics || (scan?.reason ? scanDiagnostics(scan, scan.appVersion) : '');
  const rows = [
    'Expected: ' +
      String(expected || 'The hovered item should be recognized.')
        .trim()
        .slice(0, 240),
    'Detected: ' + detected,
    'Base: ' + base,
    ...(reason ? [reason] : ['Matched rolls: ' + JSON.stringify(scan?.rolls || {}).slice(0, 1400)]),
    '',
    'Steps or game version (optional): ',
  ];
  return { title, body: rows.join('\n') };
}
