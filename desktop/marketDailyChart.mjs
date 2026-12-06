const dayMs = 86400000;
export const marketDay = (date) => Date.parse(date) / dayMs;
export const dayBucket = Math.floor;

export function marketChartDayLabel(day, locale, withYear = false) {
  const date = new Date(dayBucket(day) * dayMs);
  if (!Number.isFinite(date.getTime())) return '';
  return new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    ...(withYear ? { year: 'numeric' } : {}),
  }).format(date);
}

export function marketSnapshotUtcLabel(source, day) {
  const hasSource = typeof source === 'string' && Number.isFinite(Date.parse(source));
  const date = new Date(hasSource ? Date.parse(source) : Math.round(day * dayMs));
  if (!Number.isFinite(date.getTime())) return '';
  const fraction = hasSource && source.match(/\.([0-9]+)(?:Z|[+-]\d{2}:?\d{2})$/i)?.[1];
  const iso = date.toISOString();
  return (
    iso.slice(0, 19).replace('T', ' ') +
    (fraction ? '.' + fraction : hasSource ? '' : iso.slice(19, -1)) +
    ' UTC'
  );
}

export function marketChartDayBounds(points) {
  return [points[0]?.[0], points.at(-1)?.[0]];
}

export function dailyMarketDates(dates) {
  const buckets = new Map();
  for (const date of dates) {
    const instant = marketDay(date);
    if (!Number.isFinite(instant)) continue;
    const day = dayBucket(instant);
    if (!buckets.has(day) || instant > marketDay(buckets.get(day))) buckets.set(day, date);
  }
  return [...buckets.values()].sort((a, b) => marketDay(a) - marketDay(b));
}

export function dailyMarketPeriod(dates, days, now, archived) {
  const end = archived ? Date.parse(dates.at(-1)) : now;
  const cutoff = dayBucket(end / dayMs) - days + 1;
  return dailyMarketDates(
    dates.filter((date) => {
      const instant = Date.parse(date);
      return instant <= end && dayBucket(instant / dayMs) >= cutoff;
    }),
  );
}

export function dailyMedianChange(points = []) {
  const valid = points.filter(
    (point) => Number.isFinite(point[1]) && point[1] > 0 && point[3] !== 0 && !point[4]?.state,
  );
  if (valid.length < 2) return null;
  return 100 * (valid.at(-1)[1] / valid[0][1] - 1);
}

// A missing series row is not a recorded zero (even when that day has a
// league snapshot). Drop the carried baseline only on an explicit zero/invalid
// row of this item and currency. Never attach a lot count to a carried value.
export function dailyMarketChart(
  dates,
  points,
  snapshot = (date) => ({ sourceTime: date }),
  periodEnd,
) {
  const samples = new Map(points.map((point) => [point[0], point]));
  const observed = new Map(
    dailyMarketDates(dates).map((date) => [dayBucket(marketDay(date)), date]),
  );
  const last = Math.max(
    ...observed.keys(),
    Number.isFinite(periodEnd) ? dayBucket(periodEnd / dayMs) : -Infinity,
  );
  const first = Math.min(...observed.keys());
  if (!Number.isFinite(first) || last - first > 31) return [];
  let previous,
    started = false;
  const result = [];
  for (let day = first; day <= last; day++) {
    const date = observed.get(day),
      instant = date ? marketDay(date) : day;
    const point = samples.get(instant);
    if (!point) {
      if (previous) result.push([day, previous[1], previous[2], null, { state: 'carried' }]);
      continue;
    }
    const zero = point[3] === 0;
    const invalid = !Number.isFinite(point[1]) && !Number.isFinite(point[2]);
    if (zero || invalid) {
      previous = undefined;
      if (started)
        result.push([
          instant,
          null,
          null,
          null,
          {
            ...snapshot(date),
            state: zero ? 'empty' : 'invalid',
          },
        ]);
      continue;
    }
    previous = point;
    started = true;
    result.push([...point.slice(0, 4), { ...point[4], ...snapshot(date) }]);
  }
  return result;
}

// Slopes at a shared vertex match on both sides. Each magnitude is at most
// that of either adjacent secant, keeping Bezier controls ordered in each run.
export function marketCurve(points, axis, smooth) {
  const slope = (a, b) => (b.x === a.x ? 0 : (b[axis] - a[axis]) / (b.x - a.x));
  const tangent = (a, b) =>
    Math.sign(a) === Math.sign(b) ? Math.sign(a) * Math.min(Math.abs(a), Math.abs(b)) : 0;
  return points
    .map((p, i) => {
      if (!i) return 'M' + p.x + ' ' + p[axis];
      const prev = points[i - 1];
      if (!smooth) {
        const dx = (p.x - prev.x) * 0.35;
        return `C${prev.x + dx} ${prev[axis]} ${p.x - dx} ${p[axis]} ${p.x} ${p[axis]}`;
      }
      const m = slope(prev, p);
      const left = i > 1 ? tangent(slope(points[i - 2], prev), m) : m;
      const right = i + 1 < points.length ? tangent(m, slope(p, points[i + 1])) : m;
      const dx = (p.x - prev.x) / 3;
      return `C${prev.x + dx} ${prev[axis] + dx * left} ${p.x - dx} ${p[axis] - dx * right} ${p.x} ${p[axis]}`;
    })
    .join(' ');
}

export function dailyCarryPath(points) {
  let start, last;
  const paths = [];
  function end(next) {
    if (!last) return;
    let path = `M${start.x} ${start.y} H${last.x}`;
    if (next?.y != null && dayBucket(next.day) - dayBucket(last.day) === 1)
      path += ` H${next.x} V${next.y}`;
    paths.push(path);
    last = undefined;
  }
  for (const point of points) {
    if (point.state === 'carried') {
      if (start?.y != null) last = point;
      continue;
    }
    end(point);
    start = point;
  }
  end();
  return paths.join(' ');
}
