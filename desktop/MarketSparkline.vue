<script setup>
import { localTime } from './localTime.mjs';
import { t } from './locale';
import { computed, ref, useId, watchPostEffect } from 'vue';
import {
  dailyCarryPath,
  dayBucket,
  marketChartDayLabel,
  marketCurve,
  marketSnapshotUtcLabel,
} from './marketDailyChart.mjs';
import { chartTooltipPosition } from './chartTooltipPosition.mjs';
const props = defineProps({
  points: { type: Array, default: undefined },
  currency: { type: String, default: undefined },
  locale: { type: String, default: undefined },
  smooth: Boolean,
  daily: Boolean,
  minimumPrice: Boolean,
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
      (Number.isFinite(p[1]) ||
        (props.large && Number.isFinite(p[2])) ||
        ['empty', 'invalid'].includes(p[4]?.state)),
  ),
);
const prices = computed(() => observations.value.map(([, price]) => price).filter(Number.isFinite));
const scaleValues = computed(() => [
  ...prices.value.filter(Number.isFinite),
  ...(props.large ? observations.value.map((p) => p[2]).filter(Number.isFinite) : []),
]);
const low = computed(() => Math.min(...scaleValues.value));
const high = computed(() => Math.max(...scaleValues.value));
const chart = computed(() => {
  const position = (day) => (props.daily ? dayBucket(day) : day);
  const start = position(observations.value[0]?.[0]),
    span = position(observations.value.at(-1)?.[0]) - start;
  const pad = props.large ? 10 : 4;
  const y = (value) =>
    high.value === low.value
      ? height.value / 2
      : pad + ((height.value - 2 * pad) * (high.value - value)) / (high.value - low.value);
  return observations.value.map(([day, price, minimum, count, metadata]) => ({
    ...metadata,
    minimum,
    count,
    minY: props.large && Number.isFinite(minimum) ? y(minimum) : null,
    day,
    price,
    x: span ? pad + ((width.value - 2 * pad) * (position(day) - start)) / span : width.value / 2,
    y: Number.isFinite(price) ? y(price) : null,
  }));
});
const fillId = 'market-fill-' + useId();
function groupsFor(axis) {
  const groups = [];
  let gap = false;
  for (const p of chart.value) {
    if (p[axis] == null || p.state === 'carried') {
      gap = true;
      continue;
    }
    const previous = groups.at(-1)?.at(-1);
    if (
      gap ||
      !previous ||
      (props.daily ? dayBucket(p.day) - dayBucket(previous.day) > 1 : p.day - previous.day >= 2)
    )
      groups.push([]);
    gap = false;
    groups.at(-1).push(p);
  }
  return groups;
}
const segments = computed(() => groupsFor('y'));
const minimumSegments = computed(() => groupsFor('minY'));
const markers = computed(() =>
  segments.value.flatMap((group) => {
    if (props.daily || group.length === 1) return group;
    if (props.smooth) return [];
    if (props.large || chart.value.length < 12) return group;
    return group.at(-1) === chart.value.at(-1) ? group.slice(-1) : [];
  }),
);
const curve = (points, axis) => marketCurve(points, axis, props.daily || props.smooth);
const carry = computed(() => (props.daily ? dailyCarryPath(chart.value) : ''));
const carryMarkers = computed(() =>
  chart.value.filter((p) => p.state === 'carried' && p.y != null),
);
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
const showActiveDot = computed(
  () => active.value?.y != null && !active.value.state && (!props.smooth || props.daily),
);
const dotPosition = (point, axis = 'y') => ({
  left: (100 * point.x) / width.value + '%',
  top: (100 * point[axis]) / height.value + '%',
});
const stroke = computed(() =>
  prices.value.at(-1) < prices.value[0]
    ? '#e5aa84'
    : prices.value.at(-1) > prices.value[0]
      ? '#80d8ba'
      : '#9aafbf',
);
function timestamp(day) {
  if (props.daily) return marketChartDayLabel(day, props.locale);
  return localTime(Math.round(day * 86400000), props.locale);
}
function timestampIso(day) {
  const date = new Date(Math.round(day * 86400000));
  return Number.isFinite(date.getTime()) ? date.toISOString() : undefined;
}
function readoutTime(point) {
  if (!props.daily) return timestamp(point.day);
  if (point.state === 'carried') return marketChartDayLabel(point.day, props.locale, true);
  return marketSnapshotUtcLabel(point.sourceTime, point.day);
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
    <span class="plot-frame" :style="{ '--plot-accent': large ? '#80d8ba' : stroke }">
      <svg
        :viewBox="'0 0 ' + width + ' ' + height"
        preserveAspectRatio="none"
        @pointermove="move"
        @pointerenter="move"
        @pointerleave="clear"
        @pointercancel="clear"
      >
        <defs>
          <linearGradient
            :id="fillId"
            x1="0"
            x2="0"
            y1="0"
            y2="1"
            gradientUnits="objectBoundingBox"
          >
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
          class="market-price-path"
          :d="path('y')"
          fill="none"
          :stroke="large ? '#80d8ba' : stroke"
          :stroke-width="smooth || daily ? 1.6 : 2"
          stroke-linecap="round"
          vector-effect="non-scaling-stroke"
          stroke-linejoin="round"
        />
        <path
          v-if="carry"
          class="market-price-carry"
          :d="carry"
          fill="none"
          :stroke="large ? '#80d8ba' : stroke"
          stroke-dasharray="4 4"
          vector-effect="non-scaling-stroke"
          stroke-width="1.25"
          opacity=".75"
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
      </svg>
      <span class="plot-markers" aria-hidden="true">
        <span
          v-for="p in markers"
          :key="p.day"
          class="plot-dot market-price-dot"
          :class="{ endpoint: !daily && p === chart.at(-1) }"
          :style="dotPosition(p)"
        ></span>
        <span
          v-for="p in carryMarkers"
          :key="'carry-' + p.day"
          class="plot-dot market-price-carried-dot"
          :style="dotPosition(p)"
        ></span>
        <template v-if="large">
          <span
            v-for="p in minimumSegments.flat()"
            :key="'min-' + p.day"
            class="plot-dot plot-minimum-dot"
            :style="dotPosition(p, 'minY')"
          ></span>
        </template>
        <span
          v-if="showActiveDot"
          class="plot-dot plot-active-dot"
          :style="dotPosition(active)"
        ></span>
      </span>
    </span>
    <div v-if="large" class="dates">
      <span>{{ timestamp(chart[0].day) }}</span>
      <small v-if="daily" class="axis-zone">{{ t('Дни по UTC') }}</small>
      <span v-if="chart.length > 1">{{ timestamp(chart.at(-1).day) }}</span>
    </div>
    <div v-if="large && daily" class="market-chart-key">
      <small><i class="recorded" aria-hidden="true"></i>{{ t('Наблюдаемая медиана') }}</small>
      <small v-if="minimumSegments.length">
        <i class="minimum" aria-hidden="true"></i>{{ t('Мин.') }}
      </small>
      <small v-if="carry">
        <i class="carried" aria-hidden="true"></i>{{ t('Нет нового наблюдения цены') }}
      </small>
    </div>
    <Teleport to="body">
      <div v-if="active" ref="readout" class="readout" role="tooltip">
        <small v-if="daily || active.live">
          {{
            t(active.state === 'carried' ? 'День (UTC)' : daily ? 'Время снимка (UTC)' : 'Снимок')
          }}
        </small>
        <time
          :datetime="
            active.state === 'carried'
              ? timestampIso(active.day)?.slice(0, 10)
              : active.sourceTime || timestampIso(active.day)
          "
        >
          {{ readoutTime(active) }}
        </time>
        <div v-if="active.live || active.capped" class="readout-labels">
          <small v-if="active.live">{{ t('Последний снимок рынка') }}</small>
          <small v-if="active.capped">{{ t('Лимит API') }}</small>
        </div>
        <div v-if="active.state === 'carried'">
          {{ t('Нет нового наблюдения цены') }}
          <div>
            {{ t('Предыдущая цена') }}: <strong>{{ price(active.price) }} {{ currency }}</strong>
          </div>
        </div>
        <div v-else-if="active.state === 'empty'">
          {{ t(active.capped ? 'Нет предложений в выборке' : 'Нет предложений в снимке') }}
        </div>
        <div v-else-if="active.state === 'invalid'">{{ t('Нет пригодной цены в снимке') }}</div>
        <template v-else>
          <small v-if="daily">{{ t('Цены выставления') }}</small>
          <div class="readout-values">
            <span v-if="active.y != null">
              <template v-if="large || daily"
                >{{ t(minimumPrice ? 'Мин.' : 'Медиана') + ' ' }}
              </template>
              <strong>{{ price(active.price) }} {{ currency }}</strong>
            </span>
            <span v-if="large && active.minY != null">
              {{ t('Мин.') }} <strong>{{ price(active.minimum) }} {{ currency }}</strong>
            </span>
            <span v-if="daily && minimumPrice && Number.isFinite(active.median)">
              {{ t('Медиана') }} <strong>{{ price(active.median) }} {{ currency }}</strong>
            </span>
            <span v-if="(large || daily) && active.count != null">
              {{ t('Лотов') }} <strong>{{ active.count }}</strong>
            </span>
          </div>
        </template>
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
.plot-frame {
  position: relative;
  display: block;
  min-width: 0;
}
.plot-markers {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.plot-dot {
  position: absolute;
  width: 4px;
  height: 4px;
  box-sizing: border-box;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  background: var(--plot-accent);
}
.plot-dot.endpoint {
  width: 5px;
  height: 5px;
}
.market-price-carried-dot {
  border: 1px solid var(--plot-accent);
  background: #172130;
}
.large .market-price-dot,
.large .market-price-carried-dot {
  width: 6px;
  height: 6px;
}
.plot-minimum-dot {
  background: #f4bd75;
}
.plot-active-dot {
  width: 6px;
  height: 6px;
  background: #ecfff9;
  box-shadow: 0 0 0 2px #c6ffeb38;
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
  flex-wrap: wrap;
  gap: 2px 10px;
}
.dates .axis-zone {
  margin-inline: 4px;
  color: #a0b6c4;
}
.market-chart-key {
  grid-column: 2;
  display: flex;
  flex-wrap: wrap;
  gap: 3px 12px;
  color: #aab8c7;
  margin-top: 7px;
}
.market-chart-key small {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
}
.market-chart-key i {
  display: inline-block;
  flex: none;
}
.market-chart-key .recorded {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #80d8ba;
}
.market-chart-key .minimum,
.market-chart-key .carried {
  width: 13px;
  border-top: 1px dashed #f4bd75;
}
.market-chart-key .carried {
  border-color: #80d8ba;
  position: relative;
}
.market-chart-key .carried::after {
  content: '';
  position: absolute;
  top: -4px;
  left: 3px;
  width: 6px;
  height: 6px;
  border: 1px solid #80d8ba;
  border-radius: 50%;
  background: #172130;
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
.readout-labels {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 6px;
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
