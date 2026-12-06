// Count unknown native reward formats locally without treating them as currency
// or persisting any of the original message text.
const NON_WALLET_CARDS = new Set(['core', 'gnome_key', 'rune']);

function rewardCandidate(line) {
  const local = /^\[[\d.:-]+\]\[\s*\d+\]LogBrokenOath: Display: (.+?)\s*$/.exec(line)?.[1];
  if (!local) return null;
  if (/^Delve\d+: depth cache opened\b/.test(local)) return 'depthCache';
  const card = /^QhikPick\d+: card \d+ paid\b(?:\s+([a-z0-9_]+))?/.exec(local);
  return card && !NON_WALLET_CARDS.has(card[1]) ? 'oathCard' : null;
}

function recordRewardFormat(farm, line, time, recognized) {
  if (
    farm.open == null ||
    typeof recognized !== 'function' ||
    (!line.includes('depth cache opened') && !line.includes('paid'))
  )
    return;
  const source = rewardCandidate(line);
  if (!source || time(line) === null || recognized(line)) return;
  const counts = (farm.rewardWarnings ||= {});
  counts[source] = Math.min(999, (counts[source] || 0) + 1);
}

module.exports = { recordRewardFormat };
