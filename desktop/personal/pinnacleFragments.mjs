import names from './pinnacleFragments.json' with { type: 'json' };

export function isPinnacleFragment(id) {
  return typeof id === 'string' && id.startsWith('pinnacle:') && Object.hasOwn(names, id.slice(9));
}

export function pinnacleFragmentName(id, locale) {
  return isPinnacleFragment(id) ? names[id.slice(9)][locale === 'ru' ? 1 : 0] : null;
}
