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
