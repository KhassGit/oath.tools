<script setup>
import { computed, ref, nextTick } from 'vue';
import SearchChoice from '../SearchChoice.vue';
import ModFinder from '../ModFinder.vue';
import { locale, t } from '../locale';
import { slotRules } from './slotRules.mjs';
import { applyTierChoice, rollBounds } from './tierChoice.mjs';
import {
  groupCheckState,
  isModifierChecked,
  setGroupChecked,
  setModifierChecked,
} from './groupChecks.mjs';
const props = defineProps({
  mods: { type: Array, default: undefined },
  item: { type: Object, default: undefined },
  catalog: { type: Object, default: undefined },
  searchBase: { type: String, default: undefined },
  slotFilter: { type: String, default: undefined },
  defenceFilter: { type: String, default: undefined },
  eligibleBase: { type: Function, default: undefined },
});
const statGroups = defineModel({ type: Array, required: true });

const editor = ref(null);
function focusGroup(id) {
  nextTick(() => {
    const el = editor.value?.querySelector('[data-group="' + id + '"] .finder');
    el?.querySelector('button.add-filter')?.focus();
    el?.scrollIntoView({ block: 'nearest' });
  });
}
const fmt = (n) => Number(n.toFixed(2)).toLocaleString(locale.value);
function addGroup(type = 'AND') {
  const id = Math.max(0, ...statGroups.value.map((group) => group.id)) + 1;
  focusGroup(id);
  const group = { id, type, min: 1, max: '', query: '', rules: [] };
  statGroups.value.push(group);
  return statGroups.value.at(-1);
}
function runeEffects(id) {
  const effects = props.catalog.socketRunes?.[id.slice(5)]?.effects;
  if (!effects) return [];
  const tags = props.catalog.baseTags?.[props.searchBase];
  if (tags) return effects[tags.includes('Weapon') ? 'Weapon' : 'Armour'] || [];
  return Object.entries(effects).flatMap(([kind, lines]) =>
    lines.map((line) => kind + ' · ' + line),
  );
}
const finderOptions = computed(() =>
  props.mods
    .flatMap((m) => {
      const sides = new Map();
      for (const id of m.ids) {
        const side = id.startsWith('rune:')
          ? 'Rune'
          : id.includes('/unique:')
            ? 'Unique'
            : props.item?.modTypes?.[id] || 'Other';
        if (!sides.has(side)) sides.set(side, []);
        sides.get(side).push(id);
      }
      const riven = m.ids.filter((id) => id.startsWith('riven95_'));
      const variants = Object.entries(props.catalog.originIds || {}).flatMap(([origin, allIds]) => {
        const ids = m.ids.filter((id) => allIds.includes(id));
        return ids.length
          ? [{ key: origin + '|' + m.label, side: origin, origin, label: m.label, ids }]
          : [];
      });
      if (riven.length)
        variants.push({ key: 'Riven|' + m.label, side: 'Riven', label: m.label, ids: riven });
      return variants.concat(
        [...sides].map(([side, ids]) => ({
          key: side + '|' + m.label,
          label: m.label,
          aliases: side === 'Rune' ? runeEffects(ids[0]) : [],
          side,
          ids,
        })),
      );
    })
    .concat(
      [
        {
          key: 'local-es-percent',
          label: 'X% increased Energy Shield (local defences)',
          side: 'Prefix',
          ids: ['defence_inc', 'riven95_defence_inc'],
          requiresDefence: 'EnergyShield',
          aliases: ['% ES', 'ES %', 'percent ES', 'процент ЕС', '% энерг щит'],
        },
      ],
      slotRules,
      ...[true, false].map((extra) => ({
        key: extra ? 'unique-extra' : 'unique-native',
        label: extra
          ? 'Unique with extra affixes (possible Vow)'
          : 'Unique with native affixes only',
        aliases: extra ? ['vow', 'обет'] : ['nonvow', 'non-vow', 'без обета'],
        side: 'Pseudo',
        ids: [],
        extraAffixes: extra,
      })),
      ['Fire', 'Cold', 'Lightning', 'Poison', 'Elemental'].map((element) => ({
        key: 'pseudo-resist-' + element,
        label: element + ' resistance from explicit affixes',
        side: 'Pseudo',
        aliases: ['total resistance', 'сопротивление', element],
        ids: [],
        sumWeights: Object.fromEntries(
          Object.entries(props.catalog.affixStats || {})
            .filter(
              ([, [stat, mode, tags]]) =>
                stat === 'Resist' &&
                mode === 'Flat' &&
                (element === 'Elemental'
                  ? tags.some((t) => ['Fire', 'Cold', 'Lightning', 'Elemental'].includes(t))
                  : tags.includes(element) || (element !== 'Poison' && tags.includes('Elemental'))),
            )
            .map(([id, [, , tags]]) => [
              id,
              element === 'Elemental' && tags.includes('Elemental') ? 3 : 1,
            ]),
        ),
      })),
      [
        ...new Set(
          Object.entries(props.catalog.implicits || {})
            .filter(([base]) => !props.searchBase || base === props.searchBase)
            .flatMap(([, lines]) => lines),
        ),
      ].map((implicit) => ({
        key: 'Implicit|' + implicit,
        label: implicit,
        side: 'Implicit',
        implicit,
        ids: [],
      })),
    )
    .sort((a, b) => a.label.localeCompare(b.label)),
);
const scopedTags = computed(() => {
  const tags = props.catalog.baseTags || {};
  if (props.searchBase) return [tags[props.searchBase] || []];
  if (props.slotFilter || props.defenceFilter)
    return Object.keys(tags)
      .filter(props.eligibleBase)
      .map((id) => tags[id]);
  return null;
});
function tierOptions(rule) {
  if (rule.observedOrigin === 'Unique' || rule.side === 'Unique') return [];
  const ranges = new Map();
  for (const id of rule.ids) {
    const def = props.catalog.tierDefs?.[id];
    if (!def) continue;
    const [required, excluded, tiers] = def;
    if (
      scopedTags.value &&
      !scopedTags.value.some(
        (tags) =>
          (!required.length || required.some((t) => tags.includes(t))) &&
          !excluded.some((t) => tags.includes(t)),
      )
    )
      continue;
    tiers.forEach(([lo, hi], i) => {
      const rank = id.startsWith('riven95_') ? 0 : i + 1;
      const bounds = ranges.get(rank);
      ranges.set(rank, bounds ? [Math.min(lo, bounds[0]), Math.max(hi, bounds[1])] : [lo, hi]);
    });
  }
  if (typeof rule.tier === 'number' && !ranges.has(rule.tier)) ranges.set(rule.tier, null);
  return [
    { value: '', label: t('Любой тир') },
    ...[...ranges]
      .sort(([a], [b]) => a - b)
      .map(([value, bounds]) => ({
        value,
        label: 'T' + value,
        bounds,
        detail: bounds ? '[' + bounds.map(fmt).join('–') + ']' : '',
      })),
  ];
}
function selectTier(group, rule, value) {
  applyTierChoice(rule, value, group.type);
  if (value !== '' && !group.disabled) setModifierChecked(group, rule, true);
}
function shownBounds(rule) {
  return rollBounds(rule, tierOptions(rule).find((option) => option.value === rule.tier)?.bounds);
}
function ruleSummary(group, rule) {
  if (group.type === 'WEIGHTED SUM') return '× ' + rule.weight;
  const { min, max } = shownBounds(rule);
  return (min === '' ? '…' : min) + '–' + (max === '' ? '…' : max);
}
function addRule(group, option) {
  group.rules.push({
    ...option,
    min: option.slotIndex == null ? '' : 1,
    max: '',
    weight: 1,
    tier: '',
  });
  setModifierChecked(group, group.rules.at(-1), true);
}
const defaultGroup = computed(() => statGroups.value.find((group) => group.type === 'AND'));
function pickRequired(option) {
  const group = defaultGroup.value || addGroup();
  addRule(group, option);
  group.collapsed = false;
  focusGroup(group.id);
}
const groupHelp = {
  AND: 'Все выбранные моды',
  NOT: 'Исключить лоты с любым совпадением',
  IF: 'Если мод есть, он должен попасть в диапазон',
  COUNT: 'Количество совпавших модов',
  'WEIGHTED SUM': 'Сумма первых значений модов с учётом веса',
};
</script>
<template>
  <div ref="editor" class="stat-builder">
    <div v-if="!defaultGroup" class="mod-actions">
      <ModFinder :options="finderOptions" :rules="defaultGroup?.rules || []" @pick="pickRequired" />
    </div>
    <section
      v-for="(g, index) in statGroups"
      :key="g.id"
      class="statgroup"
      :data-group="g.id"
      :class="{ muted: groupCheckState(g) === 'off' && g.rules.length }"
    >
      <header>
        <input
          type="checkbox"
          :checked="groupCheckState(g) === 'on'"
          :indeterminate="groupCheckState(g) === 'mixed'"
          :aria-checked="groupCheckState(g) === 'mixed' ? 'mixed' : groupCheckState(g) === 'on'"
          :disabled="!g.rules.length"
          :aria-label="t('Группа модов') + ' ' + (index + 1)"
          @change="setGroupChecked(g, $event.target.checked)"
        />
        <button class="foldgroup" :aria-expanded="!g.collapsed" @click="g.collapsed = !g.collapsed">
          {{ !g.collapsed ? '▾' : '▸' }} {{ t('Группа модов') }} {{ index + 1 }} ·
          {{ g.rules.length }}</button
        ><SearchChoice
          v-model="g.type"
          :label="t('Условие')"
          :options="[...Object.keys(groupHelp).map((value) => ({ value, label: value }))]"
        /><button
          :aria-label="t('Удалить')"
          :title="t('Удалить')"
          @click="statGroups.splice(index, 1)"
        >
          ×
        </button>
      </header>
      <template v-if="!g.collapsed"
        ><small v-if="g.type !== 'AND'">{{ t(groupHelp[g.type]) }}</small>
        <div v-if="['COUNT', 'WEIGHTED SUM'].includes(g.type)" class="rule-fields group-range">
          <label
            >{{ t('От')
            }}<input
              v-model.number="g.min"
              type="number"
              :min="g.type === 'COUNT' ? 0 : undefined"
              :step="g.type === 'COUNT' ? 1 : 'any'"
              placeholder="—" /></label
          ><label
            >{{ t('До')
            }}<input
              v-model.number="g.max"
              type="number"
              :min="g.type === 'COUNT' ? 0 : undefined"
              :step="g.type === 'COUNT' ? 1 : 'any'"
              placeholder="—"
          /></label>
        </div>
        <div
          v-for="(r, i) in g.rules"
          :key="r.key"
          class="mod"
          :class="{ on: isModifierChecked(g, r) }"
          :data-side="r.side"
        >
          <button
            type="button"
            class="check"
            role="checkbox"
            :aria-checked="isModifierChecked(g, r)"
            :aria-label="r.label"
            @click="setModifierChecked(g, r, !isModifierChecked(g, r))"
          >
            <i>{{ isModifierChecked(g, r) ? '✓' : '' }}</i>
            <span class="mod-label" :title="r.effects?.join(' · ')">{{
              r.observed?.length
                ? r.label.replace(/\bX\b/g, r.observed[0]).replace(/\bY\b/g, r.observed[1] ?? 'Y')
                : r.label
            }}</span>
            <span v-if="r.side || r.observedOrigin" class="mod-tags">
              <small v-if="r.side" class="affixside">{{ t(r.side) }}</small>
              <small v-if="r.observedOrigin" class="origin-label">{{ r.observedOrigin }}</small>
            </span>
          </button>
          <select
            v-if="tierOptions(r).length > 1"
            class="tier-select"
            :title="r.observedTier?.join(' · ')"
            :aria-label="t('Тир') + ' · ' + r.label"
            :value="r.tier ?? ''"
            @change="
              selectTier(g, r, $event.target.value === '' ? '' : Number($event.target.value))
            "
          >
            <option v-for="o in tierOptions(r)" :key="o.value" :value="o.value">
              {{
                o.value === ''
                  ? r.observedTier?.[0]?.replace(/\/T/g, '/') || t('Тир')
                  : o.label + (r.tier === o.value && !r.exactTier && o.value ? '+' : '')
              }}
              {{ o.value === r.tier ? '' : o.detail }}
            </option></select
          ><small v-else-if="r.observedTier" class="rolltier">{{ r.observedTier[0] }}</small
          ><span v-else class="tier-slot-empty" aria-hidden="true"></span>
          <details class="rule-edit" :name="'rule-range-' + g.id">
            <summary
              :title="ruleSummary(g, r)"
              :aria-label="r.label + ' · ' + t('Условие') + ': ' + ruleSummary(g, r)"
            >
              {{ ruleSummary(g, r) }}
            </summary>
          </details>
          <div class="rule-fields">
            <label v-if="g.type === 'WEIGHTED SUM'"
              >{{ t('Вес') }}<input v-model.number="r.weight" type="number" step="any" /></label
            ><template v-else
              ><label
                >{{ t('От')
                }}<input
                  :value="shownBounds(r).min"
                  type="number"
                  step="any"
                  placeholder="—"
                  @input="
                    r.min = $event.target.value === '' ? '' : $event.target.valueAsNumber
                  " /></label
              ><label
                >{{ t('До')
                }}<input
                  :value="shownBounds(r).max"
                  type="number"
                  step="any"
                  placeholder="—"
                  @input="
                    r.max = $event.target.value === '' ? '' : $event.target.valueAsNumber
                  " /></label
              ><template v-for="(axis, axisIndex) in r.extraAxes" :key="axisIndex">
                <label
                  >{{ t('От') }} Y<input v-model.number="axis.min" type="number" step="any"
                /></label>
                <label
                  >{{ t('До') }} Y<input v-model.number="axis.max" type="number" step="any"
                /></label> </template
            ></template>
            <button
              type="button"
              :aria-label="t('Удалить')"
              :title="t('Удалить')"
              @click="g.rules.splice(i, 1)"
            >
              ×
            </button>
          </div>
        </div>
        <ModFinder :options="finderOptions" :rules="g.rules" @pick="addRule(g, $event)" />
      </template>
    </section>
    <SearchChoice
      class="addgroup"
      :label="t('Группа модов')"
      :placeholder="'＋ ' + t('Группа модов')"
      :options="
        Object.keys(groupHelp).map((value) => ({
          value,
          label: value,
          detail: t(groupHelp[value]),
        }))
      "
      @update:model-value="addGroup"
    />
  </div>
</template>
<style scoped src="./StatGroupEditor.css"></style>

<style scoped src="./ItemModifiers.css"></style>
