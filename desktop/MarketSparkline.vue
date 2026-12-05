<script setup>
import { localTime } from './localTime.mjs';
import { t } from './locale';
import { computed, ref, useId, watchPostEffect } from 'vue';
import { chartTooltipPosition } from './chartTooltipPosition.mjs';
const props = defineProps({
  points: { type: Array, default: undefined },
  currency: { type: String, default: undefined },
  locale: { type: String, default: undefined },
  smooth: Boolean,
  large: Boolean,
});
const selected = ref(null);
const cursor = ref(null);
const readout = ref(null);
const width = computed(() => (props.large ? 720 : 100));
const height = computed(() => (props.large ? 128 : 26));
const observations = computed(() =>
  (props.points ?? []).filter(
    (p) =>
      Array.isArray(p) &&
      Number.isFinite(p[0]) &&
      (Number.isFinite(p[1]) || (props.large && Number.isFinite(p[2]))),
  ),
);
const prices = computed(() => observations.value.map(([, price]) => price));
const scaleValues = computed(() => [
  ...prices.value.filter(Number.isFinite),
  ...(props.large ? observations.value.map((p) => p[2]).filter(Number.isFinite) : []),
]);
const low = computed(() => Math.min(...scaleValues.value));
const high = computed(() => Math.max(...scaleValues.value));
const chart = computed(() => {
  const start = observations.value[0]?.[0],
    span = observations.value.at(-1)?.[0] - start;
  const pad = props.large ? 10 : 4;
  const y = (value) =>
    high.value === low.value
      ? height.value / 2
      : pad + ((height.value - 2 * pad) * (high.value - value)) / (high.value - low.value);
  return observations.value.map(([day, price, minimum, count]) => ({
    minimum,
    count,
    minY: props.large && Number.isFinite(minimum) ? y(minimum) : null,
    day,
    price,
    x: span ? pad + ((width.value - 2 * pad) * (day - start)) / span : width.value / 2,
    y: Number.isFinite(price) ? y(price) : null,
  }));
});
const fillId = 'market-fill-' + useId();
function groupsFor(axis) {
  const groups = [];
  let gap = false;
  for (const p of chart.value) {
    if (p[axis] == null) {
      gap = true;
      continue;
    }
    const previous = groups.at(-1)?.at(-1);
    if (gap || !previous || p.day - previous.day >= 2) groups.push([]);
    gap = false;
    groups.at(-1).push(p);
  }
  return groups;
}
const segments = computed(() => groupsFor('y'));
const minimumSegments = computed(() => groupsFor('minY'));
const markers = computed(() =>
  segments.value.flatMap((group) => {
    if (group.length === 1) return group;
    if (props.smooth) return [];
    if (props.large || chart.value.length < 12) return group;
    return group.at(-1) === chart.value.at(-1) ? group.slice(-1) : [];
  }),
);
function curve(points, axis) {
  return points
    .map((p, i) => {
      if (!i) return 'M' + p.x + ' ' + p[axis];
      if (props.smooth) {
        const prev = points[i - 1];
        const slope = (a, b) => (b.x === a.x ? 0 : (b[axis] - a[axis]) / (b.x - a.x));
        const tangent = (a, b) => (a * b <= 0 ? 0 : (2 * a * b) / (a + b));
        const m = slope(prev, p);
        const left = i > 1 ? tangent(slope(points[i - 2], prev), m) : m;
        const right = i + 1 < points.length ? tangent(m, slope(p, points[i + 1])) : m;
        const step = (p.x - prev.x) / 3;
        return `C${prev.x + step} ${prev[axis] + step * left} ${p.x - step} ${p[axis] - step * right} ${p.x} ${p[axis]}`;
      }
      const prev = points[i - 1],
        dx = (p.x - prev.x) * 0.35;
      return (
        'C' +
        (prev.x + dx) +
        ' ' +
        prev[axis] +
        ' ' +
        (p.x - dx) +
        ' ' +
        p[axis] +
        ' ' +
        p.x +
        ' ' +
        p[axis]
      );
    })
    .join(' ');
}
const path = (axis) =>
  (axis === 'minY' ? minimumSegments.value : segments.value)
    .map((group) => curve(group, axis))
    .join(' ');
const area = computed(() =>
  segments.value
    .filter((g) => g.length > 1)
    .map(
      (g) =>
        curve(g, 'y') +
        ' L' +
        g.at(-1).x +
        ' ' +
        height.value +
        ' L' +
        g[0].x +
        ' ' +
        height.value +
        ' Z',
    )
    .join(' '),
);
const active = computed(() => chart.value[selected.value]);
const stroke = computed(() =>
  prices.value.at(-1) < prices.value[0]
    ? '#e5aa84'
    : prices.value.at(-1) > prices.value[0]
      ? '#80d8ba'
      : '#9aafbf',
);
function timestamp(day) {
  return localTime(Math.round(day * 86400000), props.locale);
}
function timestampIso(day) {
  const date = new Date(Math.round(day * 86400000));
  return Number.isFinite(date.getTime()) ? date.toISOString() : undefined;
}
function price(value) {
  return value.toLocaleString(props.locale, { maximumFractionDigits: 4 });
}
function move(event) {
  const box = event.currentTarget.getBoundingClientRect();
  if (!box.width) return;
  cursor.value = { x: event.clientX, y: event.clientY };
  const x = (width.value * (event.clientX - box.left)) / box.width;
  selected.value = chart.value.reduce(
    (best, p, i, a) => (Math.abs(p.x - x) < Math.abs(a[best].x - x) ? i : best),
    0,
  );
}
function clear() {
  selected.value = cursor.value = null;
}
watchPostEffect((onCleanup) => {
  const pointer = cursor.value;
  const element = readout.value;
  // Track the active sample so dimensions are measured after its copy changes.
  if (!active.value || !pointer || !element) return;
  function place() {
    const box = element.getBoundingClientRect();
    const pos = chartTooltipPosition(
      pointer.x,
      pointer.y,
      box.width,
      box.height,
      document.documentElement.clientWidth,
      document.documentElement.clientHeight,
    );
    element.style.left = pos.left + 'px';
    element.style.top = pos.top + 'px';
    element.style.visibility = 'visible';
  }
  place();
  window.addEventListener('resize', place);
  onCleanup(() => window.removeEventListener('resize', place));
});
</script>
<template>
  <div v-if="chart.length" class="spark" :class="{ large }">
    <div v-if="large" class="scale" :class="{ flat: high === low }">
      <span>{{ price(high) }}</span><span v-if="high !== low">{{ price(low) }}</span>
    </div>
    <svg
      :viewBox="'0 0 ' + width + ' ' + height"
      preserveAspectRatio="none"
      @pointermove="move"
      @pointerenter="move"
      @pointerleave="clear"
      @pointercancel="clear"
    >
      <defs>
        <linearGradient :id="fillId" x1="0" x2="0" y1="0" y2="1" gradientUnits="objectBoundingBox">
          <stop offset="0%" :stop-color="large ? '#80d8ba' : stroke" stop-opacity=".28" />
          <stop offset="100%" :stop-color="large ? '#80d8ba' : stroke" stop-opacity=".015" />
        </linearGradient>
      </defs>
      <path :d="area" :fill="'url(#' + fillId + ')'" />
      <g v-if="large" stroke="#344352" stroke-dasharray="3 5">
        <line
          v-for="y in [10, height / 2, height - 10]"
          :key="y"
          x1="0"
          :x2="width"
          :y1="y"
          :y2="y"
        />
      </g>
      <path
        :d="path('y')"
        fill="none"
        :stroke="large ? '#80d8ba' : stroke"
        :stroke-width="smooth ? 1.6 : 2"
        stroke-linecap="round"
        vector-effect="non-scaling-stroke"
        stroke-linejoin="round"
      />
      <circle
        v-for="p in markers"
        :key="p.day"
        :cx="p.x"
        :cy="p.y"
        :r="p === chart.at(-1) ? 2.8 : 1.5"
        :fill="large ? '#80d8ba' : stroke"
      />
      <template v-if="large">
        <path
          :d="path('minY')"
          fill="none"
          stroke="#f4bd75"
          stroke-dasharray="5 4"
          vector-effect="non-scaling-stroke"
          stroke-width="1.7"
        />
        <circle
          v-for="p in minimumSegments.flat()"
          :key="p.day"
          :cx="p.x"
          :cy="p.minY"
          r="2"
          fill="#f4bd75"
        />
      </template>
      <line
        v-if="active"
        :x1="active.x"
        :x2="active.x"
        y1="0"
        :y2="height"
        stroke="#adc2d1"
        stroke-dasharray="2 4"
      />
      <g v-if="active?.y != null && !smooth">
        <circle :cx="active.x" :cy="active.y" r="5.5" fill="#c6ffeb" opacity=".22" />
        <circle :cx="active.x" :cy="active.y" r="2.8" fill="#ecfff9" stroke="#233f39" />
      </g>
    </svg>
    <div v-if="large" class="dates">
      <span>{{ timestamp(chart[0].day) }}</span><span v-if="chart.length > 1">{{
        timestamp(chart.at(-1).day)
      }}</span>
    </div>
    <Teleport to="body">
      <div v-if="active" ref="readout" class="readout" role="tooltip">
        <time :datetime="timestampIso(active.day)">
          {{ timestamp(active.day) }}
        </time>
        <div class="readout-values">
          <span v-if="active.y != null">
            <template v-if="large">{{ t('Медиана') }} </template>
            <strong>{{ price(active.price) }} {{ currency }}</strong>
          </span>
          <span v-if="large && active.minY != null">
            {{ t('Мин.') }} <strong>{{ price(active.minimum) }} {{ currency }}</strong>
          </span>
          <span v-if="large && active.count != null">
            {{ t('Лотов') }} <strong>{{ active.count }}</strong>
          </span>
        </div>
      </div>
    </Teleport>
  </div>
  <span v-else>{{ t('Нет наблюдений') }}</span>
</template>
<style scoped>
.spark {
  position: relative;
  display: inline-block;
  vertical-align: middle;
}
svg {
  display: block;
  width: 94px;
  height: 26px;
  cursor: crosshair;
}
.large {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  column-gap: 10px;
  width: 100%;
}
.large svg {
  width: 100%;
  height: 128px;
}
.scale,
.dates {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: #aab8c7;
  font-variant-numeric: tabular-nums;
}
.scale {
  flex-direction: column;
  padding: 4px 0;
}
.scale.flat {
  justify-content: center;
}
.dates {
  grid-column: 2;
  padding-top: 4px;
}
.readout {
  position: fixed;
  top: 0;
  left: 0;
  visibility: hidden;
  z-index: 1100;
  pointer-events: none;
  user-select: none;
  box-sizing: border-box;
  width: max-content;
  max-width: min(300px, calc(100vw - 16px));
  overflow-wrap: anywhere;
  padding: 7px 10px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  box-shadow: 0 3px 12px #080f1855;
  border: 1px solid #53677a;
  border-radius: 6px;
  background: #172130;
  color: #adc2d1;
}
.readout time {
  display: block;
  margin-bottom: 4px;
}
.readout-values {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 9px;
}
.readout strong {
  color: #f0f3f5;
}
</style>
