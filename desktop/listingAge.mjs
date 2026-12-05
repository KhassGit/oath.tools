export const LISTING_LISTED_AT = 14;

const day = 86400000;
const hour = 3600000;
const minute = 60000;

const formats = new Map();
function relative(locale, numeric) {
  const key = String(locale) + ':' + numeric;
  if (!formats.has(key))
    formats.set(key, new Intl.RelativeTimeFormat(locale, { style: 'short', numeric }));
  return formats.get(key);
}

export function listingAge(listedAt, now, locale) {
  // A local time, corrupt value or future date is not a trusted listing age.
  const instant =
    typeof listedAt === 'string' && /(?:Z|[+-]\d{2}:\d{2})$/i.test(listedAt)
      ? Date.parse(listedAt)
      : NaN;
  if (!Number.isFinite(instant) || !Number.isFinite(now) || instant > now) return '—';
  const elapsed = now - instant;
  if (elapsed < minute) return relative(locale, 'auto').format(0, 'second');
  const [unit, interval] =
    elapsed >= day ? ['day', day] : elapsed >= hour ? ['hour', hour] : ['minute', minute];
  return relative(locale, 'always').format(-Math.floor(elapsed / interval), unit);
}
