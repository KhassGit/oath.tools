import gameIndex from './gameIndex.json';
import passiveSources from './passiveStatSources.json';
import { passiveSourceKey } from './passiveWikiEntries.mjs';
import sockets from './socketItems.json';
import catalog from './cubeItems.json';
import { formatUniqueMod, hasDisplayableUniqueMod, uniqueItemTitle } from './formatUniqueMod.mjs';
const gain = 'Per 10 points|За 10 очков|每10点|10점당';
const example = 'Example|Пример|示例|예시';
// Broken Oath: Data/Gameplay/scaling.json (attribute coefficients) and reminders.json.
const attributes = [
  {
    id: 'stat-strength',
    title: 'Strength|Сила|力量|힘',
    keys: 'str сила здоровье броня stun knockback',
    headings: [gain, example],
    paragraphs: [
      '+5 life, 4% increased armour and 2% increased melee physical damage.|+5 здоровья, 4% увеличения брони и 2% увеличения физического урона в ближнем бою.|+5生命，护甲提高4%，近战物理伤害提高2%。|생명력 +5, 방어도 4% 증가, 근접 물리 피해 2% 증가.',
      'From 90 to 100 Strength you gain those bonuses and reach the first Bulwark threshold (+2% block).|При переходе с 90 до 100 Силы вы получите эти бонусы и достигнете первого порога Bulwark (+2% к блоку).|力量从90升至100时还会获得第一档 Bulwark（格挡 +2%）。|힘이 90에서 100이 되면 첫 Bulwark 보너스(막기 +2%)도 얻습니다.',
    ],
  },
  {
    id: 'stat-dexterity',
    title: 'Dexterity|Ловкость|敏捷|민첩',
    keys: 'dex ловкость уклонение скорость атаки roll',
    headings: [gain, example],
    paragraphs: [
      '+20 base evasion, 4% increased evasion and 1% increased attack speed.|+20 к базовому уклонению, 4% увеличения уклонения и 1% увеличения скорости атаки.|+20基础闪避，闪避提高4%，攻击速度提高1%。|기본 회피 +20, 회피 4% 증가, 공격 속도 1% 증가.',
      'With 100 Dexterity, the attribute contributes 200 base evasion and 40% increased evasion. The percentage also scales evasion from equipment.|При 100 Ловкости атрибут даёт 200 базового уклонения и 40% увеличения уклонения. Процент применяется и к уклонению с экипировки.|100敏捷提供200基础闪避和40%闪避提高。该百分比也作用于装备提供的闪避。|민첩 100은 기본 회피 200과 회피 40% 증가를 제공합니다. 장비의 회피에도 이 증가량이 적용됩니다.',
    ],
  },
  {
    id: 'stat-intelligence',
    title: 'Intelligence|Интеллект|智慧|지능',
    keys: 'int инта интеллект curse effect эффект проклятий мана energy shield minion',
    headings: [
      gain,
      'Curse effect at 530 Intelligence|Эффект проклятий при 530 Интеллекта|530智慧的诅咒效果|지능 530의 저주 효과',
    ],
    paragraphs: [
      '+5 mana, +5 base energy shield, 4% increased energy shield, 2% increased spell damage and 1% increased minion damage. The game also specifies +1% ailment duration and +1% curse effect.|+5 маны, +5 базового энергощита, 4% увеличения энергощита, 2% увеличения урона чар и 1% увеличения урона приспешников. Игра также задаёт +1% к длительности состояний и +1% к эффекту проклятий.|+5魔力、+5基础能量护盾，能量护盾提高4%，法术伤害提高2%，召唤物伤害提高1%。游戏还列出异常状态持续时间和诅咒效果各+1%。|마나 +5, 기본 에너지 보호막 +5, 보호막 4%, 주문 피해 2%, 소환수 피해 1% 증가. 게임 데이터에는 상태 이상 지속시간과 저주 효과도 각각 +1%로 설정되어 있습니다.',
      '530 Intelligence gives 53% increased curse slow. The game tooltip explicitly excludes increased damage taken from this Intelligence bonus. See Curse effect for the Guardian example.|530 Интеллекта усиливают замедление от проклятий на 53%. По подсказке игры этот бонус Интеллекта не повышает получаемый целью урон. Пример для стража — в статье «Эффект проклятий».|530 智慧使诅咒减速增强 53%。游戏说明明确指出该智慧加成不会增加目标承受的伤害。守卫示例见诅咒效果。|지능 530이면 저주 감속이 53% 강해집니다. 게임 설명에 따르면 이 지능 보너스로 받는 피해는 증가하지 않습니다. 수호자 예시는 저주 효과 항목에 있습니다.',
    ],
  },
].map((entry) => ({
  category: 'characterStats',
  group: 'attributes',
  imageSrc: './currency/oathshard.png',
  recipe: entry.title.split('|')[0],
  ...entry,
}));

const otherStats = [
  [
    'Resist',
    'Resistance|Сопротивления',
    'The usual cap is 75%. Rupture penalties apply before the cap. With 95% fire resistance and a 30-point penalty, you have 65% effective fire resistance.|Обычный предел — 75%. В Разломе штраф вычитается до применения предела. Например, при 95% сопротивления огню и штрафе в 30 пунктов у героя останется 65%.',
  ],
  [
    'MaxResist',
    'Maximum resistance|Максимальное сопротивление',
    'A bonus to maximum resistance raises the cap, up to 85%. With 80% fire resistance from gear and +2 to maximum fire resistance, you can use 77% before penalties.|Бонус к максимальному сопротивлению поднимает предел вплоть до 85%. Если экипировка даёт 80% сопротивления огню и +2 к его максимуму, до штрафов действует 77%.',
  ],
  [
    'EsRecharge',
    'Energy shield recharge|Перезарядка энергощита',
    'Base recharge starts after 2.5 seconds without damage and restores 20% of maximum energy shield per second. With 500 maximum shield that is 100 per second while recharging.|Базовая перезарядка начинается через 2,5 секунды без урона и восстанавливает 20% максимального энергощита в секунду. При максимуме 500 это 100 единиц в секунду во время перезарядки.',
  ],
  [
    'ManaRegen',
    'Mana regeneration|Регенерация маны',
    'Each second you recover 1.5% of maximum mana before modifiers. With 800 maximum mana that is 12 mana per second.|Каждую секунду восстанавливается 1,5% максимума маны до бонусов. При запасе 800 маны это 12 маны в секунду.',
  ],
  [
    'LifeRegen',
    'Life regeneration|Регенерация здоровья',
    'Base life regeneration is zero. A modifier that restores 8 life per second restores 40 life in five seconds if you are missing at least that much.|Базовая регенерация здоровья равна нулю. Свойство «8 здоровья в секунду» восстановит за пять секунд 40 здоровья, если персонажу не хватает хотя бы 40.',
  ],
  [
    'Life',
    'Maximum Life|Максимум здоровья',
    'Life determines how much damage you can take after defences.|Когда урон проходит через защиту, он отнимает здоровье.',
  ],
  [
    'Mana',
    'Maximum Mana|Максимум маны',
    'Mana pays for skills. Maximum mana sets the size of the pool.|Умения расходуют ману. Эта характеристика задаёт размер её запаса.',
  ],
  [
    'EnergyShield',
    'Energy Shield|Энергощит',
    'Check the modifier wording: a local bonus changes the shield on that item.|Смотрите формулировку свойства. Локальный бонус повышает энергощит самого предмета.',
  ],
  [
    'Armour',
    'Armour|Броня',
    'A local armour modifier changes the armour on the item.|Локальный бонус к броне увеличивает броню самого предмета.',
  ],
  [
    'AttackSpeed',
    'Attack speed|Скорость атаки',
    'A faster attack takes less time. Check the modifier for weapon or skill restrictions.|Повышение скорости сокращает время атаки. В тексте свойства указано, ограничен ли бонус оружием или умением.',
  ],
  [
    'CastSpeed',
    'Cast speed|Скорость сотворения чар',
    'Faster casting shortens the cast time of spells.|Повышение скорости сокращает время сотворения чар.',
  ],
];
const statKeys = { 'stat-strength': 'Str', 'stat-dexterity': 'Dex', 'stat-intelligence': 'Int' };
export const characterStats = [
  ...attributes,
  {
    id: 'stat-CurseEffect',
    stat: 'CurseEffect',
    title: 'Curse effect|Эффект проклятий|诅咒效果|저주 효과',
    recipe: 'Curse effect',
    keys: 'курс эффект сила проклятий curse effect woe sentence boss guardian RL RT',
    category: 'characterStats',
    group: 'combatStats',
    imageSrc: './currency/oathshard.png',
    headings: [
      'Does the area level matter?|Что меняет уровень локации|区域等级的影响|지역 레벨의 영향',
      'Woe of Rime on a Guardian|Пример на страже: Woe of Rime|守卫示例：Woe of Rime|수호자 예시: Woe of Rime',
      'Intelligence and Dread|Интеллект и Dread|智慧与恐惧|지능과 공포',
    ],
    paragraphs: [
      'In the build 101 curse table, all seven Woes have a Guardian multiplier of ×0.5. All four Sentences list ×1. These coefficients are fixed in the table. No separate penalty per area level, Rupture Level or Riven Tier was found in the reviewed data.|В таблице проклятий сборки 101 у всех семи Woe множитель на страже равен ×0,5, у всех четырёх Sentence указан ×1. В проверенных данных отдельного штрафа за уровень локации, Rupture Level или Riven Tier не найдено.|版本 101 的诅咒表中，七种 Woe 对守卫的系数都是 ×0.5，四种 Sentence 都是 ×1。已核查的数据未列出区域等级、RL 或 RT 的额外惩罚。|빌드 101 저주 표에서 수호자 계수는 Woe 7종 모두 ×0.5, Sentence 4종 모두 ×1입니다. 확인한 데이터에는 지역 레벨, RL, RT별 추가 페널티가 없습니다.',
      'With no Dread or other bonuses, Woe of Rime starts at 8% increased cold damage taken. Using the Guardian coefficient gives 8% × 0.5 = 4%. The table gives the same 4% at RL 150 and RL 155 when only RL changes. This is the curse contribution to cold damage taken.|Без Dread и других бонусов Woe of Rime даёт цели на 8% больше получаемого урона холодом. Для стража по таблице получается 8% × 0,5 = 4%. На RL 150 и RL 155 при прочих равных вклад проклятия одинаков — 4% к получаемому урону холодом.|不计恐惧和其他加成，Woe of Rime 的承受冰冷伤害基础加成为 8%。对守卫为 8% × 0.5 = 4%。其他条件相同时，RL 150 和 155 的结果都是 4%。|공포와 다른 보너스가 없으면 Woe of Rime의 받는 냉기 피해 증가량은 기본 8%입니다. 수호자에게는 8% × 0.5 = 4%로, 나머지 조건이 같으면 RL 150과 155 모두 같습니다.',
      'The game tooltip assigns Intelligence to curse slow: 10 Intelligence gives 1% stronger slow. It does not raise damage taken. Woe of Rime separately gains 3% effect per Dread, up to 10 stacks on a boss.|По подсказке игры каждые 10 Интеллекта усиливают замедление от проклятия на 1%. Получаемый целью урон от Интеллекта не растёт. У Woe of Rime есть отдельный бонус: +3% эффекта за заряд Dread, до 10 зарядов на боссе.|游戏说明中，每 10 智慧使诅咒减速增强 1%，不会增加目标承受的伤害。Woe of Rime 每层恐惧另加 3% 效果，首领上限 10 层。|게임 설명에 따르면 지능 10마다 저주 감속이 1% 강해지며 받는 피해는 증가하지 않습니다. Woe of Rime은 공포 중첩당 효과가 3% 증가하고 보스에게는 최대 10중첩입니다.',
    ],
  },
  ...otherStats.map(([stat, title, description]) => ({
    id: 'stat-' + stat,
    stat,
    title,
    recipe: title.split('|')[0],
    category: 'characterStats',
    group: 'combatStats',
    imageSrc: './currency/oathshard.png',
    headings: ['Effect|Что даёт'],
    paragraphs: [description],
  })),
];

const shape = (text) => text.replace(/\d+(?:\.\d+)?|\b[XY]\b/g, '#').trim();
const templates = new Map(catalog.mods.map((mod) => [shape(mod.label), mod.key]));
const bases = new Map(catalog.bases.map((base) => [base.id, base]));
const runeIds = new Set(sockets.filter((item) => item.group === 'runes').map((item) => item.id));
for (const page of characterStats) {
  const stat = page.stat || statKeys[page.id];
  const sourceStats = [stat, ...(statKeys[page.id] ? ['Attributes'] : [])];
  page.passiveTargets = new Map();
  page.passiveRows = sourceStats.flatMap((sourceStat) =>
    (passiveSources[sourceStat] || []).map(([name, region, mode, tags, value, count]) => {
      const row = [
        name,
        region || '—',
        [mode, ...tags].join(' · '),
        String(value) + (mode === 'Flat' && !['Resist', 'MaxResist'].includes(stat) ? '' : '%'),
        String(count),
      ];
      page.passiveTargets.set(row, passiveSourceKey(name, region, sourceStat, mode, tags, value));
      return row;
    }),
  );
  const resist = stat === 'Resist' || stat === 'MaxResist';
  const elements = ['Fire', 'Cold', 'Lightning', 'Poison'];
  page.headers = resist
    ? ['Item|Предмет', 'Fire|Огонь', 'Cold|Холод', 'Lightning|Молния', 'Poison|Яд']
    : [
        'Item|Предмет',
        'Flat|Флет',
        'Increased / reduced|Увеличение / снижение',
        'More / less|Множитель',
      ];
  page.rows = [];
  page.statTargets = {};
  function addItem(name, target, base, lines, socketRows = []) {
    const cols = page.headers.slice(1).map(() => new Set());
    function add(key, text) {
      if (!key || !(key[0] === stat || (key[0] === 'Attributes' && statKeys[page.id]))) return;
      if (resist) {
        const tags = key[2];
        const amount = text
          .replace(
            / to (?:all |maximum |all maximum )?(?:Fire|Cold|Lightning|Poison|Elemental) Resistances?$/i,
            '',
          )
          .replace('+-', '−');
        elements.forEach((element, index) => {
          if (tags.includes(element) || (element !== 'Poison' && tags.includes('Elemental')))
            cols[index].add(amount);
        });
        return;
      }
      const col = ['Flat', 'Inc', 'More'].indexOf(key[1]);
      if (col >= 0) cols[col].add(text);
    }
    for (const text of base?.implicit || []) add(templates.get(shape(text)), text);
    for (const line of lines) {
      if (hasDisplayableUniqueMod(line)) add(line.key, formatUniqueMod(line));
    }
    for (const [slot, text] of socketRows) {
      if (!/^(Weapon|Armour)\|/.test(slot)) continue;
      for (const effect of text.split(/, (?=[+-]?\d|[A-Z])/)) {
        const label = effect.replace(/^(\d+) Flat (\w+) Resist$/, '+$1% to $2 Resistance');
        add(templates.get(shape(label)), slot.split('|')[0] + ': ' + label);
      }
    }
    if (cols.every((col) => !col.size)) return;
    if (socketRows.length && runeIds.has(target)) page.hasRuneBonuses = true;
    page.rows.push([name, ...cols.map((col) => [...col].join(' · ') || '—')]);
    page.statTargets[name] = target;
  }
  for (const base of bases.values()) addItem(base.name, base.id, base, []);
  for (const item of catalog.uniques) {
    addItem(uniqueItemTitle(item), 'unique-' + item.id, bases.get(item.base), item.lines);
  }
  for (const socket of sockets) addItem(socket.title, socket.id, null, [], socket.rows);
  page.rows.sort((a, b) => a[0].localeCompare(b[0]));
}

// Patch 113 raised the full penalty at RL 55 to 55 percentage points.
const resistance = characterStats.find((page) => page.stat === 'Resist');
const fullPenalty = 55;
const normalResistanceCap = 75;
resistance.headings.push('Rupture penalty|Штраф в разломах');
resistance.paragraphs.push(
  'Below RL 55, each 11 Rupture Levels subtract 10 percentage points. From RL 55, Patch 113 applies a 55-point penalty: you need 130% before the penalty to reach the usual 75% cap. Bonuses to maximum resistance can raise the cap up to 85%.|До RL 55 каждые 11 уровней разлома снижают сопротивление на 10 процентных пунктов. С RL 55 по патчу 113 штраф составляет 55 пунктов: для обычного предела 75% нужно набрать 130% до штрафа. Бонусы к максимуму сопротивления могут поднять предел до 85%.',
);
resistance.penaltyRows = Array.from({ length: 6 }, (_, step) => {
  const penalty = step === 5 ? fullPenalty : step * 10;
  return [
    step === 5 ? '55+' : (step === 0 ? 1 : step * 11) + '–' + (step * 11 + 10),
    penalty ? '−' + penalty : '0',
    normalResistanceCap + penalty + '%',
  ];
});
resistance.related = [...(resistance.related || []), 'patch-113'];
resistance.damageTables = [
  ['active', gameIndex.gems, 'Skill gems|Камни умений'],
  ['support', gameIndex.supports, 'Support gems|Камни поддержки'],
].map(([group, gems, title]) => {
  const related = gems.filter((g) => /resistan/i.test(g.desc));
  const rows = related.map((g) => [g.name, g.desc]);
  return {
    group,
    title,
    headers: ['Gem|Камень', 'Game description|Описание в игре'],
    rows,
    targets: new Map(rows.map((row, i) => [row, related[i].id])),
  };
});
