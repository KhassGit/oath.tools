<script setup>
import ItemArtwork from '../ItemArtwork.vue';
import vowRules from './vowRulesData.mjs';
import CubeTray from './CubeTray.vue';
import { computed, nextTick, ref, watch } from 'vue';
import data from './cubeItems.json';
import SearchChoice from '../SearchChoice.vue';
import DonorEditor from './DonorEditor.vue';
import { availableMods, craftStep } from './craftSession.mjs';
import { formatLine } from './cubeCraft.mjs';
import { workpiece as item, commitStep, undoStep, resetItem } from './workpiece.js';
import { locale } from '../locale';
import { translate } from './catalog.mjs';
import { itemIcon, coinIcon, coinName } from '../marketArt.js';
const props = defineProps({
  guide: { type: Object, default: undefined },
  recipes: { type: Array, default: undefined },
});
const msg = (s) => translate(s, locale.value);
const editor = ref(null),
  basePicker = ref(null);
async function chooseBase() {
  if (!editor.value) return;
  editor.value.open = true;
  await nextTick();
  basePicker.value?.openPicker();
}
const element = ref('Cold');
const bind = ref(''),
  donors = ref([]),
  mark = ref(''),
  ml = ref(84),
  forgeNumber = ref(1);
const unique = computed(() => data.uniques.find((u) => u.id === item.value.unique));
function equip(id) {
  const u = data.uniques.find((u) => u.id === id);
  if (!u) return;
  resetItem(u.base);
  item.value.rarity = 'Unique';
  item.value.unique = u.id;
  item.value.values = u.lines.map((l) => [l.hi, l.hi2]);
}
const recipeId = ref(props.guide.id),
  selected = ref(''),
  target = ref(''),
  min = ref(null),
  rank = ref(20),
  family = ref('Ward'),
  rl = ref(160),
  odds = ref(''),
  editing = ref(!item.value.steps.length);
watch(
  () => props.guide.id,
  (id) => (recipeId.value = id),
);
const recipe = computed(() => props.recipes.find((r) => r.id === recipeId.value) || props.guide);
const idolMending = computed(() => recipe.value.recipe === 'Idol Mending');
const needsLine = computed(
  () =>
    [
      'UpgradeMod',
      'EchoUpgrade',
      'EchoRemove',
      'RemoveMod',
      'EchoReroll',
      'RerollMod',
      'ReplaceMod',
    ].includes(recipe.value.kind) ||
    ['Resist Turning', 'Idol Resist Turning'].includes(recipe.value.recipe),
);
const base = computed(() => data.bases.find((b) => b.id === item.value.base));
const mods = computed(() => availableMods(data, item.value));
const selection = computed(() => ({
  mod: selected.value,
  target: target.value,
  family: family.value,
  rl: rl.value,
  ml: ml.value,
  forgeNumber: forgeNumber.value,
  donors: donors.value,
  mark: mark.value,
  bind: bind.value,
  uniques: data.uniques,
  bases: data.bases,
  jewels: data.jewels,
  element: element.value,
  outputMods: (base, level) => availableMods(data, { base, level }),
}));
const attempt = (rng = Math.random) =>
  craftStep(item.value, recipe.value, base.value, mods.value, selection.value, rng);
const preview = computed(() => {
  try {
    attempt(() => 0.5);
    return '';
  } catch (e) {
    return e.message;
  }
});
watch([item, recipe, selection, target, min, rank], () => (odds.value = ''), { deep: true });
const shelf = computed(() =>
  props.recipes.filter(
    (r) =>
      r.category === 'forge' &&
      (['RemoveMod', 'AddSocket', 'Reforge'].includes(r.kind) ||
        r.costs?.some(([id, n]) => id === 'oathsteel' && n > 0)),
  ),
);
const showCompatible = ref(false);
const compatible = computed(() =>
  !showCompatible.value
    ? []
    : props.recipes.filter((r) => {
        if (r.category !== 'cube') return false;
        try {
          craftStep(item.value, r, base.value, mods.value, selection.value, () => 0.5);
          return true;
        } catch {
          return false;
        }
      }),
);
const confirmClear = ref(false);
watch(
  [item, recipe, selection],
  () => {
    confirmClear.value = false;
  },
  { deep: true },
);
const clearsLines = computed(
  () =>
    recipe.value.category === 'cube' &&
    item.value.rows.length > 0 &&
    ['Blank Slate', 'Family Reforge', 'Restring'].includes(recipe.value.recipe),
);
function apply() {
  if (clearsLines.value && !confirmClear.value) {
    confirmClear.value = true;
    return;
  }
  commitStep(attempt());
  confirmClear.value = false;
  editing.value = false;
}
function estimate() {
  if (idolMending.value) return;
  let hit = 0;
  const runs = 500;
  for (let i = 0; i < runs; i++) {
    try {
      const next = attempt();
      if (
        !next.destroyed &&
        next.rows.some(
          (m) =>
            m.id === target.value &&
            m.tier <= rank.value &&
            (min.value == null || min.value === '' || m.roll >= min.value),
        )
      )
        hit++;
    } catch {
      // Rejected rolls count as misses in this sample.
    }
  }
  odds.value = hit + ' / ' + runs + ' · ' + ((100 * hit) / runs).toFixed(1) + '%';
}
function changeBase(id) {
  resetItem(id);
  selected.value = '';
  target.value = '';
}
</script>
<template>
  <article class="bench">
    <header v-if="recipe.category === 'forge'" class="forge-head">
      <button
        class="forge-slot"
        :disabled="!!item.steps.length"
        :title="msg('Choose starting base|Выбрать исходную базу')"
        @click="chooseBase"
      >
        <ItemArtwork :src="itemIcon(item.base, item.unique)" :alt="base.name" />
      </button>
      <div>
        <small>{{ msg('Forge|Кузница') }} · {{ base.name }}</small>
        <h1>{{ recipe.recipe }}</h1>
      </div>
      <div class="potential">
        <small>Forge Potential</small><strong>{{ item.potential }}</strong>
      </div>
    </header>
    <CubeTray
      v-else
      :recipe="recipe.recipe"
      :entries="[
        {
          name: unique?.name || base.name,
          icon: itemIcon(item.base, item.unique),
          choose: item.steps.length ? null : chooseBase,
        },
        ...Object.entries(recipe.materialCosts || {}).map(([id, count]) => ({
          name: coinName(id),
          count,
          icon: coinIcon(id),
        })),
      ]"
    />
    <div class="fields">
      <label
        >{{ msg('Recipe|Рецепт')
        }}<SearchChoice
          v-model="recipeId"
          :options="
            recipes.map((r) => ({
              value: r.id,
              label: r.recipe,
              detail: r.category === 'forge' ? 'Forge' : 'Cube',
            }))
          " /></label
      ><button :disabled="!item.steps.length" @click="undoStep">
        {{ msg('Undo step|Отменить шаг') }}</button
      ><button
        @click="
          resetItem(item.base);
          editing = true;
        "
      >
        {{ msg('New item|Новый предмет') }}
      </button>
    </div>
    <div v-if="recipe.category === 'forge'" class="recipe-shelf">
      <button
        v-for="r in shelf"
        :key="r.id"
        :title="msg(r.outcome || r.recipe)"
        :aria-pressed="recipe.id === r.id"
        @click="recipeId = r.id"
      >
        <img v-if="r.imageSrc" :src="r.imageSrc" alt="" />{{ r.recipe }}
      </button>
    </div>
    <template v-else
      ><button :aria-expanded="showCompatible" @click="showCompatible = !showCompatible">
        {{ msg('Recipes for this item|Рецепты для этого предмета') }}
      </button>
      <div v-if="showCompatible" class="recipe-shelf">
        <button
          v-for="r in compatible"
          :key="r.id"
          @click="
            recipeId = r.id;
            showCompatible = false;
          "
        >
          {{ r.recipe }}</button><small v-if="!compatible.length">{{
          msg('No match with these inputs|Для выбранных компонентов рецептов нет')
        }}</small>
      </div></template
    >
    <p>{{ msg(recipe.outcome) }}</p>
    <details
      v-if="!item.steps.length"
      ref="editor"
      :open="editing"
      @toggle="editing = $event.target.open"
    >
      <summary>{{ msg('Edit starting item|Настроить исходный предмет') }}</summary>
      <div v-if="!item.steps.length" class="fields item-fields">
        <label
          >{{ msg('Base|База')
          }}<SearchChoice
            ref="basePicker"
            :model-value="item.base"
            :options="data.bases.map((b) => ({ value: b.id, label: b.name }))"
            @update:model-value="changeBase" /></label
        ><label
          >ilvl<input
            v-model.number="item.level"
            type="number"
            min="1"
            max="100"
            @change="
              item.level = Math.min(100, Math.max(1, item.level));
              item.rows = [];
            " /></label
        ><label
          >{{ msg('Rarity|Редкость')
          }}<select v-model="item.rarity" @change="item.rows = []">
            <option v-for="r in ['Normal', 'Magic', 'Rare', 'Unique']" :key="r">{{ r }}</option>
          </select></label
        ><label v-if="item.rarity === 'Unique'"
          >Unique<SearchChoice
            :model-value="item.unique"
            :options="data.uniques.map((u) => ({ value: u.id, label: u.name }))"
            @update:model-value="equip" /></label
        ><label
          >Base Grade<input v-model.number="item.grade" type="number" min="1" max="100" /></label
        ><label
          >Forge Potential<input v-model.number="item.potential" type="number" min="0" /></label
        ><label
          >{{ msg('Quality|Качество')
          }}<input v-model.number="item.quality" type="number" min="0" /></label
        ><label
          >{{ msg('Empty sockets|Пустые сокеты')
          }}<input v-model.number="item.sockets" type="number" min="0"
        /></label>
      </div>
      <DonorEditor
        v-if="!item.steps.length && ['Magic', 'Rare'].includes(item.rarity)"
        v-model="item.rows"
        :mods="mods"
        :title="base.name"
        :side-limit="item.rarity === 'Magic' ? 1 : 3"
        :limit="item.rarity === 'Magic' ? 2 : 6"
      />
    </details>
    <div class="fields">
      <label v-if="needsLine && item.rows.length"
        >{{ msg('Modifier to change|Изменяемый мод')
        }}<SearchChoice
          v-model="selected"
          :options="item.rows.map((m) => ({ value: m.id, label: formatLine(m) }))" /></label
      ><label v-if="recipe.kind === 'EchoAdd'"
        >{{ msg('Affix to add|Какой мод добавить')
        }}<SearchChoice
          v-model="target"
          :options="mods.map((m) => ({ value: m.id, label: m.label }))" /></label
      ><label v-if="recipe.recipe.startsWith('Family')"
        >{{ msg('Jewel family|Семейство самоцвета')
        }}<select v-model="family">
          <option v-for="f in new Set(data.jewels.map((j) => j.family))" :key="f">{{ f }}</option>
        </select></label
      ><label v-if="recipe.id === 'forge_gloom_anneal'"
        >RL<input v-model.number="rl" type="number"
      /></label>
    </div>
    <div class="fields">
      <label v-if="recipe.recipe === 'Resist Turning'"
        >Lowest resist<select v-model="element">
          <option v-for="e in ['Fire', 'Cold', 'Lightning', 'Poison']" :key="e">{{ e }}</option>
        </select></label
      ><label v-if="recipe.kind === 'Bind'"
        >Unique<SearchChoice
          v-model="bind"
          :options="
            data.uniques
              .filter((u) => u.base === item.base)
              .map((u) => ({ value: u.id, label: u.name }))
          " /></label
      ><label v-if="recipe.id === 'forge_redforge'"
        >Red Forge №<input v-model.number="forgeNumber" type="number" min="1" /></label
      ><label
        v-if="
          ['Red Retempering', 'Retempering'].includes(recipe.recipe) ||
          recipe.recipe.startsWith('Runesmith')
        "
        >Monster level<input v-model.number="ml" type="number" /></label
      ><label v-if="recipe.recipe === 'Vowbinding: the Mark'"
        >Core Touched<SearchChoice
          v-model="mark"
          :options="
            data.bases
              .filter(
                (b) =>
                  b.kind === base.kind && b.slot === base.slot && b.tags.includes('CoreTouched'),
              )
              .map((b) => ({ value: b.id, label: b.name }))
          "
      /></label>
    </div>
    <DonorEditor
      v-if="['Idol Binding', 'Vowbinding: a Vow'].includes(recipe.recipe)"
      v-model="donors"
      :mods="mods"
      :title="msg('Rare donor|Редкий донор')"
    />
    <p v-if="recipe.recipe.startsWith('Regrading') || recipe.recipe === 'Red Unmaking'">
      {{
        msg(
          'Game drop weights unknown; examples use uniform draws.|Веса дропа неизвестны. Пример использует равновероятный бросок.',
        )
      }}
    </p>
    <div class="craft-cost">
      <template v-if="recipe.category === 'forge'"
        ><span v-for="[id, n] in recipe.costs.filter((c) => c[1] > 0)" :key="id"
          ><img v-if="coinIcon(id)" :src="coinIcon(id)" alt="" />{{ n }} × {{ coinName(id) }}</span
        ></template
      ><template v-else>{{ msg(recipe.ingredients) }}</template>
      <template v-if="recipe.potential">
        · Forge Potential {{ recipe.potential.join('–') }}</template
      >
    </div>
    <button class="ui-primary" :disabled="!!preview" @click="apply">
      {{
        msg(
          confirmClear
            ? 'Confirm reroll of all modifiers|Подтвердить замену всех модов'
            : recipe.category === 'forge'
              ? 'Forge item|Выковать'
              : 'Transmute|Преобразовать',
        )
      }}</button><small aria-live="polite">{{
      preview === 'Item already has a crafted modifier'
        ? msg('Crafted slot occupied|Слот крафтового мода занят')
        : preview === 'No same-or-better tier replacement in this sandbox'
          ? msg(
              'No same-or-better tier replacement in this sandbox|В симуляторе нет замены того же или более высокого тира|模拟器中没有同阶或更高阶的替换词缀|시뮬레이터에 같은 등급 이상의 대체 옵션이 없습니다',
            )
          : preview
    }}</small
    ><button
      v-if="
        preview === 'Item already has a crafted modifier' &&
        recipes.some((r) => r.kind === 'RemoveCrafted')
      "
      @click="recipeId = recipes.find((r) => r.kind === 'RemoveCrafted').id"
    >
      {{ msg('Choose Unmake|Выбрать Unmake') }} →
    </button>
    <p v-if="idolMending">
      {{
        msg(
          'Patch 114: tier cannot get worse. Exact replacement odds are unverified.|Патч 114: тир не понижается. Точные шансы замены не подтверждены.|补丁 114：词缀阶级不会降低。具体替换概率尚未验证。|패치 114: 등급이 낮아지지 않습니다. 정확한 교체 확률은 확인되지 않았습니다.',
        )
      }}
    </p>
    <details v-else>
      <summary>{{ msg('Target odds for the next step|Шанс цели на следующем шаге') }}</summary>
      <div class="fields">
        <SearchChoice
          v-model="target"
          :options="mods.map((m) => ({ value: m.id, label: m.label }))"
          placeholder="Modifier"
        /><label>Tier ≤<input v-model.number="rank" type="number" min="0" /></label
        ><label>Roll ≥<input v-model.number="min" type="number" /></label
        ><button :disabled="!!preview || !target" @click="estimate">500 ×</button
        ><output>{{ odds }}</output>
      </div>
    </details>
    <h2>{{ msg('Current item|Текущий предмет') }}</h2>
    <section class="result">
      <strong>{{ base.name }} · {{ item.rarity }} · ilvl {{ item.level }}</strong>
      <div>
        Forge Potential <b>{{ item.potential }}</b> · Grade {{ item.grade }} · Quality
        {{ item.quality }}% · Sockets {{ item.sockets }}
      </div>
      <div v-for="(l, i) in unique?.lines" :key="i">
        {{ l.label.replace('X', item.values[i][0]).replace('Y', item.values[i][1]) }}
      </div>
      <div v-if="item.rows.length" class="affix-columns">
        <section v-for="side in ['Prefix', 'Suffix']" :key="side">
          <h3>{{ side === 'Prefix' ? msg('Prefixes|Префиксы') : msg('Suffixes|Суффиксы') }}</h3>
          <component
            :is="needsLine ? 'button' : 'div'"
            v-for="r in item.rows.filter((row) => row.side === side)"
            :key="r.id"
            class="affix-line"
            :aria-pressed="needsLine ? selected === r.id : undefined"
            @click="needsLine && (selected = r.id)"
          >
            <b>T{{ r.tier }}</b> · {{ formatLine(r) }}
            {{ r.crafted ? msg(' · Crafted| · Крафт') : '' }}
            {{
              r.vow
                ? ' · Vow ' + r.vow + (' · ' + Math.round(vowRules.Shares[r.vow - 1] * 100) + '%')
                : ''
            }}
          </component>
        </section>
      </div>
      <div v-if="item.products">{{ item.products.join(' · ') }}</div>
      <div v-if="item.runeHold">Dwarven Rune Socket</div>
      <div v-if="item.sealed || item.destroyed">{{ item.destroyed ? 'Destroyed' : 'Unsworn' }}</div>
    </section>
    <details v-if="item.steps.length">
      <summary>
        {{ msg('Materials and step history|Материалы и история шагов') }} · {{ item.steps.length }}
      </summary>
      <span v-for="(n, c) in item.spent" :key="c">{{ n }} × {{ coinName(c) }}&#x3000;</span>
      <ol>
        <li v-for="(s, i) in item.steps" :key="i">{{ s.name }} · −{{ s.potential }} FP</li>
      </ol>
    </details>
  </article>
</template>
<style scoped>
.bench {
  padding: 18px;
  background: #1a2934;
  border: 1px solid #495d6a;
  border-radius: 8px;
}
.fields {
  display: flex;
  align-items: end;
  gap: 8px;
  flex-wrap: wrap;
  margin: 10px 0;
}
.fields label {
  display: grid;
}
.fields input {
  width: 72px;
}
.bench button,
.bench input,
.bench select {
  background: #263846;
  color: inherit;
  padding: 5px;
  border: 1px solid #526475;
  border-radius: 4px;
}
.bench button:disabled {
  opacity: 0.5;
}
.affix-columns {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 235px), 1fr));
  gap: 12px;
}
.affix-columns h3 {
  font-size: 13px;
  color: #a6c8c0;
}
.affix-line {
  display: block;
  width: 100%;
  text-align: left;
  padding: 5px 0;
}
.affix-line b {
  color: #ebc27f;
}
.bench .affix-line[aria-pressed='true'] {
  border-color: #8ad6be;
  background: #27463f;
}
.result {
  padding: 12px;
  background: #141e28;
  color: #ead6aa;
}
.bench small {
  margin-left: 8px;
}
.bench details {
  margin: 12px 0;
}

.bench h2 {
  font-size: 16px;
  color: #c1dfd4;
  margin: 20px 0 8px;
}
.item-fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(98px, 1fr));
  align-items: start;
  gap: 12px;
  padding: 14px;
  background: #14222c;
  border-radius: 6px;
}
.item-fields label {
  min-width: 0;
  gap: 5px;
  color: #b8cbd6;
  font-size: 13px;
}
.item-fields input,
.item-fields select {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
}
.affix-columns {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 235px), 1fr));
  gap: 12px;
}
.affix-columns h3 {
  font-size: 13px;
  color: #a6c8c0;
}
.affix-line {
  display: block;
  width: 100%;
  text-align: left;
  padding: 5px 0;
}
.affix-line b {
  color: #ebc27f;
}
.bench .affix-line[aria-pressed='true'] {
  border-color: #8ad6be;
  background: #27463f;
}
.result {
  border-left: 3px solid #8bc6ac;
  border-radius: 4px;
}
.bench small[aria-live] {
  display: inline-block;
  color: #e4ba89;
}
.craft-cost,
.craft-cost span {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.craft-cost {
  margin: 14px 0;
}
.craft-cost span {
  background: #15242e;
  padding: 4px 8px;
  border-radius: 4px;
}
.craft-cost img {
  height: 20px;
  width: 20px;
  object-fit: contain;
}
.fields:empty {
  display: none;
}
.forge-head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px;
  border: 1px solid #615843;
  border-radius: 6px;
  background: #20282b;
}
.forge-slot {
  padding: 2px;
  line-height: 0;
}
.forge-head img {
  width: 44px;
  height: 48px;
  object-fit: contain;
}
.forge-head h1 {
  margin: 0;
  color: #f2d394;
}
.forge-head small {
  color: #bdcacf;
}
.potential {
  margin-left: auto;
  text-align: right;
}
.potential strong {
  display: block;
  color: #a6ddc8;
  font-size: 24px;
}
.bench .ui-primary:enabled {
  background: #a6ddc8;
  color: #112820;
  border-color: #a6ddc8;
  font-weight: 650;
}
.recipe-shelf {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 10px 0;
}
.recipe-shelf button {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.recipe-shelf img {
  width: 20px;
  height: 20px;
  object-fit: contain;
}
.recipe-shelf button[aria-pressed='true'] {
  border-color: #9ac8b5;
  background: #29433b;
}
</style>
