const names = require('./pinnacleFragments.json');
const pickup =
  /^\[[\d.:-]+\]\[\s*\d+\]LogBrokenOath: Display: Pinnacle\d+: \+(\d+) ([a-z_]+) \(pickup\) - \d+ held, whole \d+\s*$/;

function pinnaclePickup(line) {
  const match = pickup.exec(line);
  if (!match || !Object.hasOwn(names, match[2])) return null;
  const amount = Number(match[1]);
  return Number.isSafeInteger(amount) && amount > 0 ? { id: 'pinnacle:' + match[2], amount } : null;
}

module.exports = { pinnaclePickup };
