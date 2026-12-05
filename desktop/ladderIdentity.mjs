export function classRank(hero) {
  const rank = hero.class_rank;
  return Number.isSafeInteger(rank) && rank > 0 ? rank : null;
}

export function compareClassRanks(a, b, ascending) {
  const left = classRank(a);
  const right = classRank(b);
  if (left == null || right == null) {
    return Number(left == null) - Number(right == null) || a.rank - b.rank;
  }
  return (ascending ? left - right : right - left) || a.rank - b.rank;
}

export function publishedCharacterName(hero) {
  return typeof hero.name === 'string' ? hero.name.trim() : '';
}
