<script setup>
import CraftKeywords from './CraftKeywords.vue';
import LeagueUsage from '../LeagueUsage.vue';
import EntryArt from './EntryArt.vue';
import { locale } from '../locale';
import { translate } from './catalog.mjs';
import MonsterScaling from './MonsterScaling.vue';
import PinnacleLocation from './PinnacleLocation.vue';
import RaidLocations from './RaidLocations.vue';
import bossLocations from './bossLocations.json';
import dropCatalog from './dropCatalog.json';
import { pinnacleNamedRewards } from './pinnacleGuide.mjs';
import FlaskPool from './FlaskPool.vue';
import { defences } from './combatEntries';
import { computed } from 'vue';
const props = defineProps({ entry: { type: Object, default: undefined } });
const requirements = new Set(['Level', 'ReqStr', 'ReqDex', 'ReqInt']);
const baseStats = computed(() => {
  const stats = { ...props.entry.stats };
  for (const key of requirements) delete stats[key];
  if (stats.DamageMin != null && stats.DamageMax != null) {
    const damage = stats.DamageMin + '–' + stats.DamageMax;
    delete stats.DamageMin;
    delete stats.DamageMax;
    return { Damage: damage, ...stats };
  }
  return stats;
});
const displayStats = computed(() => {
  if (props.entry.category === 'bases') return baseStats.value;
  const stats = { ...props.entry.stats };
  if (stats.SpellMin != null && stats.SpellMax != null) {
    const range = stats.SpellMin + '–' + stats.SpellMax;
    delete stats.SpellMin;
    delete stats.SpellMax;
    return { SpellDamage: range, ...stats };
  }
  return stats;
});
const pinnacleLocation = computed(() => {
  const encounter = props.entry.encounter?.pinnacle;
  const id = props.entry.keys?.replace(/^g_/, '');
  return Object.values(bossLocations).find(
    (row) =>
      row.alias &&
      (row.fragment === encounter?.fragment || id === row.alias.toLowerCase().replaceAll(' ', '_')),
  );
});
const pinnacle = computed(() => {
  const location = pinnacleLocation.value;
  return location
    ? {
        level: location.unlock,
        from: location.fragmentLevel,
        need: location.need,
        fragment: location.fragment,
        land: location.land,
      }
    : props.entry.encounter?.pinnacle;
});
const pinnacleRewards = computed(() =>
  pinnacleNamedRewards(dropCatalog, pinnacleLocation.value?.alias),
);
const raidMaps = computed(() => {
  const zones = props.entry.encounter?.guardian || props.entry.encounter?.monster || [];
  const maps = new Map();
  for (const location of Object.values(bossLocations)) {
    for (const [map, lands] of Object.entries(location.raidMaps || {})) {
      for (const land of lands.filter((z) => zones.includes(z))) {
        if (!maps.has(map)) maps.set(map, new Set());
        maps.get(map).add(land);
      }
    }
  }
  return Object.fromEntries([...maps].map(([map, lands]) => [map, [...lands]]));
});
defineEmits(['read', 'builds', 'tag']);
const msg = (t) => translate(t, locale.value);
const labels = {
  Damage: 'Damage|Урон|伤害|피해',
  Level: 'Required level|Требуемый уровень',
  DamageMin: 'Minimum damage|Минимальный урон',
  DamageMax: 'Maximum damage|Максимальный урон',
  AttacksPerSecond: 'Attacks per second|Атак в секунду',
  Crit: 'Critical chance (%)|Шанс крита (%)',
  ReqStr: 'Required Strength|Требуется силы',
  ReqDex: 'Required Dexterity|Требуется ловкости',
  ReqInt: 'Required Intelligence|Требуется интеллекта',
  ManaMultiplier: 'Mana multiplier|Множитель маны',
  GemwrightRL: 'Gemwright unlock (RL)|Покупка у ювелира (RL)',
  SignatureBonus: 'Signature class bonus|Бонус классового умения',
  ManaCost: 'Base mana cost|Базовая стоимость маны',
  WeaponKinds: 'Weapons|Оружие',
  ExcludeTags: 'Excluded tags|Исключённые теги',
  SpellDamage: 'Base spell damage|Базовый урон чар|基础法术伤害|기본 주문 피해',
  SpellMin: 'Base spell damage (min)|Базовый урон чар (мин.)',
  SpellMax: 'Base spell damage (max)|Базовый урон чар (макс.)',
  Effectiveness: 'Weapon damage multiplier|Множитель урона оружия',
  CastTime: 'Cast time (s)|Время применения (с)',
  Cooldown: 'Cooldown (s)|Перезарядка (с)',
  Delivery: 'Skill mechanic|Механика умения|技能机制|스킬 방식',
  Attribute: 'Attribute|Атрибут|属性|능력치',
  DamageType: 'Damage type|Тип урона',
  EnergyShield: 'Energy shield|Энергетический щит',
};
</script>
<template>
  <article class="entry" :class="{ base: entry.category === 'bases' }">
    <header>
      <EntryArt :entry="entry" />
      <div>
        <small>{{
          entry.gameBuild
            ? msg('Broken Oath · Build|Broken Oath · Сборка') + ' ' + entry.gameBuild
            : entry.kind ||
              msg(
                entry.group === 'support' ? 'Support gem|Гем поддержки' : 'Skill gem|Активный гем',
              )
        }}</small>
        <h1>{{ msg(entry.name) }}</h1>
      </div>
      <button
        v-if="entry.category === 'gems' && entry.group === 'active'"
        class="skill-ladder-link"
        type="button"
        @click="$emit('builds', { skill: entry.id })"
      >
        {{ msg('View in Ladder|Билды в ладдере|查看天梯配装|랭킹에서 빌드 보기') }}
        <span aria-hidden="true">→</span>
      </button>
    </header>
    <p v-if="entry.desc">
      <CraftKeywords :text="msg(entry.desc)" :current="entry" @read="$emit('read', $event)" />
    </p>
    <section v-if="entry.encounter">
      <h3 v-if="entry.encounter.guardian?.length || entry.encounter.monster?.length || pinnacle">
        {{ msg('Where to find|Где искать') }}
      </h3>
      <RaidLocations
        v-if="Object.keys(raidMaps).length"
        :maps="raidMaps"
        :zones="entry.encounter.guardian || entry.encounter.monster"
        :entry="entry"
        @read="$emit('read', $event)"
      />
      <p v-else-if="entry.encounter.guardian">
        {{ msg('Possible Rupture Guardian|Возможный страж Разлома') }} ·
        {{ entry.encounter.guardian.join(', ') }}
      </p>
      <p
        v-if="
          entry.encounter.monster && (entry.encounter.guardian || !Object.keys(raidMaps).length)
        "
      >
        {{ msg('Rupture biomes|Биомы Разлома') }} · {{ entry.encounter.monster.join(', ') }}
      </p>
      <PinnacleLocation
        v-if="pinnacle"
        :pinnacle="pinnacle"
        :entry="entry"
        @read="$emit('read', $event)"
      />
      <template v-if="pinnacleRewards.length"
        ><h3>{{ msg('Pinnacle drops|Добыча вершинной битвы') }}</h3>
        <p v-for="r in pinnacleRewards" :key="r.id">
          <CraftKeywords :text="r.name" :current="entry" @read="$emit('read', $event)" /> · RL
          {{ r.level }}+ · 1/{{ r.oneIn }}
        </p></template
      >
    </section>
    <MonsterScaling v-if="entry.monsterScaling" :key="entry.id" :entry="entry" />
    <details v-if="entry.source">
      <summary>{{ msg('Game data|Игровые данные') }} · defence_layers.json</summary>
      <pre style="white-space: pre-wrap; overflow-wrap: anywhere">{{
        JSON.stringify(entry.source, null, 2)
      }}</pre>
    </details>
    <h3 v-if="entry.group === 'support' && entry.tags.length">
      {{ msg('Requires any tag|Нужен один из тегов') }}
    </h3>
    <div class="tags">
      <button
        v-for="tag in entry.tags"
        :key="tag"
        type="button"
        :class="{ special: tag === 'CoreTouched' }"
        @click="$emit('tag', tag)"
      >
        {{ tag.replace(/([a-z])([A-Z])/g, '$1 $2') }}
      </button>
    </div>
    <div
      v-if="
        entry.category === 'bases' &&
        Object.keys(entry.stats || {}).some((k) => requirements.has(k))
      "
      class="requirements"
    >
      <strong>{{ msg('Requirements|Требования|需求|요구 사항') }}</strong>
      <template v-for="key in requirements" :key="key"
        ><span v-if="entry.stats[key] != null"
          >{{ msg(labels[key]).replace(/^(Required |Требуемый |Требуется )/i, '') }}
          <b>{{ entry.stats[key] }}</b></span
        ></template
      >
    </div>
    <dl
      v-if="Object.keys(displayStats).length"
      class="entry-stats"
      :class="{ gemStats: entry.category === 'gems' }"
    >
      <div
        v-for="(value, key) in displayStats"
        :key="key"
        :class="{ collection: Array.isArray(value) }"
      >
        <dt>
          <CraftKeywords
            v-if="key === 'Effectiveness' && entry.category === 'gems'"
            :text="msg(labels[key])"
            :current="entry"
            exact
            @read="$emit('read', $event)"
          />
          <template v-else>{{ msg(labels[key] || key) }}</template>
        </dt>
        <dd v-if="Array.isArray(value)" class="stat-options">
          <span v-for="option in value" :key="option">{{
            String(option).replace(/([a-z])([A-Z])/g, '$1 $2')
          }}</span>
        </dd>
        <dd v-else>{{ value }}</dd>
      </div>
    </dl>
    <section v-if="entry.home?.length">
      <h3>{{ msg('Home classes|Родные классы') }}</h3>
      {{ entry.home.join(' · ') }}
    </section>
    <section v-if="entry.imp?.length" class="implicits">
      <h3>{{ msg('Implicit modifiers|Встроенные модификаторы') }}</h3>
      <p v-for="line in entry.imp" :key="line">
        <CraftKeywords :text="line" :current="entry" @read="$emit('read', $event)" />
      </p>
    </section>
    <FlaskPool v-if="entry.pool" :key="entry.id" :entry="entry" />
    <section v-if="entry.attacks?.length">
      <h3>{{ msg('Attacks|Атаки') }}</h3>
      <div v-for="(a, index) in entry.attacks" :key="index">
        {{ a.Kind }} · ×{{ a.Damage ?? '—' }} · {{ a.Cooldown ?? '—' }} s
      </div>
    </section>
    <section v-if="entry.defenceLinks">
      <h3>{{ msg('Defences|Защита') }}</h3>
      <div class="tags">
        <button v-for="d in defences" :key="d.id" @click="$emit('read', d)">
          {{ msg(d.title) }} ›
        </button>
      </div>
    </section>
    <slot name="patch-history" />
    <LeagueUsage
      v-if="entry.category === 'gems'"
      :skill="entry.group === 'active' ? entry.id : undefined"
      :support="entry.group === 'support' ? entry.id : undefined"
      @read="$emit('read', $event)"
      @builds="$emit('builds', $event)"
    />
  </article>
</template>
<style scoped>
.entry {
  padding: 20px;
  background: #1a2934;
  border: 1px solid #384e5d;
  border-radius: 8px;
}
.entry header,
.tags {
  display: flex;
  align-items: center;
  gap: 12px;
}
.entry h1,
.entry dd {
  margin: 0;
}
.entry small,
.entry dt {
  color: #a7bac7;
}
.entry header .entry-art {
  width: 48px;
  height: 48px;
}
.tags {
  flex-wrap: wrap;
  gap: 6px;
}
.tags span,
.tags button {
  background: #263e44;
  padding: 4px 8px;
  border-radius: 4px;
}
.tags button:hover,
.tags button:focus-visible {
  background: #315447;
  color: #c4f4e3;
  cursor: pointer;
}
.entry .entry-stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 1px;
  background: #334650;
}
.entry .entry-stats > div {
  background: #1c2b36;
  padding: 10px;
}
.entry section {
  margin-top: 16px;
}
.entry h3 {
  margin: 0 0 7px;
}
.entry header {
  margin-bottom: 14px;
}
.entry header {
  flex-wrap: wrap;
}
.skill-ladder-link {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  margin-left: auto;
  padding: 6px 10px;
  color: #b6e4d8;
  background: #233d43;
  border: 1px solid #45696b;
  border-radius: 5px;
  cursor: pointer;
}
.skill-ladder-link:hover,
.skill-ladder-link:focus-visible {
  color: #e2fbf3;
  background: #2a514c;
}
.base header .entry-art {
  box-sizing: border-box;
  padding: 6px;
  width: 64px;
  height: 64px;
  border: 1px solid #605642;
  border-radius: 8px;
  background: #1a2228;
}
.tags .special {
  color: #f3c489;
  background: #46382c;
}
.requirements {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8px 18px;
  margin: 16px 0;
  color: #b9c9d2;
}
.requirements b {
  color: #eaf1f3;
}
.entry .entry-stats {
  background: transparent;
  gap: 6px;
}
.entry .entry-stats > div {
  border: 1px solid #324854;
  border-radius: 6px;
}
.entry dd {
  color: #c7eadd;
  font-size: 17px;
}
.implicits {
  border-left: 2px solid #729ba7;
  padding: 8px 14px;
  background: #182630;
}
.implicits p {
  margin: 4px 0;
  color: #c3d9eb;
}
</style>

<style scoped>
.entry dl.gemStats {
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  gap: 1px;
  overflow: hidden;
  margin: 16px 0;
  background: #354954;
  border: 1px solid #354954;
  border-radius: 6px;
}
.entry dl.gemStats > div {
  display: grid;
  grid-template-rows: 1fr auto;
  align-items: start;
  flex: 1 1 132px;
  min-width: 0;
  gap: 4px;
  padding: 8px 12px;
  background: #20313c;
  border: 0;
  border-radius: 0;
}
.entry dl.gemStats dt {
  font-size: 12px;
  line-height: 1.35;
  color: #acc1ca;
}
.entry dl.gemStats dd {
  font-size: 16px;
  font-weight: 600;
  line-height: 1.25;
  color: #cae7dd;
}
.entry dl.gemStats .collection {
  flex-basis: 100%;
  order: 1;
  background: #1b2b35;
}
.entry .stat-options {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 8px;
  margin-top: 4px;
}
.stat-options span {
  font-size: 13px;
  background: #223640;
  padding: 2px 6px;
  border-radius: 4px;
}
</style>
