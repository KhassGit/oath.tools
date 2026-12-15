import { combatSourceTables } from './damageTypes.js';

const effects = [
  [
    'poison',
    'Poison|Отравление|中毒|중독',
    ['Poisons', 'Poisoned', 'яд', 'отравления'],
    /\bpoison(?:s|ed|ing)?\b/i,
    'damage-poison',
    'Deep Wounds gives the supported skill +40% to Damage over Time Multiplier. This scales its Poison ticks while leaving its hit damage unchanged.|Deep Wounds даёт связанному умению +40% к множителю периодического урона. Это усиливает тики отравления. Урон самого попадания остаётся прежним.',
  ],
  [
    'ignite',
    'Ignite|Поджог|点燃|점화',
    ['Ignites', 'Ignited', 'Igniting', 'поджога'],
    /\bignit(?:e|es|ed|ing)\b/i,
    'damage-fire',
    'Contagious Flame adds 15% chance to Ignite with Fire hits. When the burning enemy dies, the Ignite spreads within 4.5 metres. Each second it can also spread to the nearest enemy within 3 metres.|Contagious Flame добавляет 15% шанса поджечь огненным попаданием. Когда горящий враг погибает, поджог распространяется в радиусе 4,5 метра. Раз в секунду он также может перейти на ближайшего врага в пределах 3 метров.',
  ],
  [
    'bleed',
    'Bleeding|Кровотечение|流血|출혈',
    ['Bleed', 'Bleeds', 'кровотечения'],
    /\bbleed(?:s|ing)?\b/i,
    'damage-physical',
    'Rend gives physical hits a 50% chance to cause Bleeding and grants 30% more Bleeding damage. With this support, slams and critical hits deal 50% of the next 4 seconds of Bleeding at once.|С поддержкой Rend физическое попадание вызывает кровотечение с шансом 50%, а кровотечение наносит на 30% больше урона. С этой поддержкой Slam и критическое попадание сразу наносят половину урона кровотечения за следующие 4 секунды.',
  ],
];
const bleedStacking115 =
  'Patch 115 notes: each hit that inflicts Bleeding adds a separate stack, up to 25 on one enemy. A Bleed tick is not another hit and does not add a stack.|По заметкам к патчу 115 каждое попадание, наложившее кровотечение, добавляет отдельный стак, до 25 на врага. Тик кровотечения не считается новым попаданием и не добавляет стак.|补丁 115 说明：每次施加流血的命中都独立添加一层，每个敌人最多 25 层。流血跳伤不是新的命中，不会添加层数。|패치 115 노트: 출혈을 부여하는 타격마다 별도 중첩이 생기며 적 하나에 최대 25회 쌓입니다. 출혈 틱은 새 타격이 아니어서 중첩을 추가하지 않습니다.';
const dot = 'codex-dot';
const damagingAilments = effects.map(([key, title, aliases, term, damage, example]) => ({
  id: 'ailment-' + key,
  category: 'codex',
  group: 'glossary',
  title,
  aliases,
  keys: aliases.join(' '),
  recipe: title.split('|')[0],
  imageSrc: './currency/oathshard.png',
  headings: [
    'Damage over time|Периодический урон',
    'Support gem interaction|Эффект камня поддержки',
    ...(key === 'bleed' ? ['Stacking|Стаки|叠加|중첩'] : []),
  ],
  paragraphs: [
    'Ticks deal damage independently of hits. On-hit effects and leech require a hit.|Тики наносят урон отдельно от попаданий. Для срабатывания эффектов при попадании и похищения требуется попадание.',
    example,
    ...(key === 'bleed' ? [bleedStacking115] : []),
  ],
  related: [dot, damage],
  damageTables: combatSourceTables(term, null, key),
}));
const elementalAilments = [
  [
    'shock',
    'Shock|Шок',
    ['Shocks', 'Shocked', 'шока'],
    /\bshock(?:s|ed|ing)?\b/i,
    'damage-lightning',
    'Shock increases the damage the target takes. Added Lightning gives the supported skill +10% chance to Shock.|Шок увеличивает получаемый целью урон. Added Lightning даёт связанному умению +10% шанса наложить шок.',
    'Gathering Storm lets the supported skill stack up to three Shocks. The strongest counts in full; each additional Shock contributes 25% of its own effect. Gathering Storm has half strength for minion skills.|С Gathering Storm связанное умение может наложить до трёх шоков. Сильнейший учитывается полностью, каждый следующий даёт 25% своего эффекта. Для умений приспешников Gathering Storm действует вполсилы.',
  ],
  [
    'chill',
    'Chill|Охлаждение',
    ['Chilled', 'Chills', 'охлаждения'],
    /\bchill(?:s|ed|ing)?\b/i,
    'damage-cold',
    'Frost Nova chills nearby enemies. A Chilled target already qualifies for bonuses that say “Chilled or Frozen”.|Frost Nova охлаждает ближайших врагов. Уже при охлаждении действуют бонусы с условием «по охлаждённой или замороженной цели».',
    'With Stormfrost, the supported skill deals 15% more Lightning damage to Chilled or Frozen enemies.|С поддержкой Stormfrost связанное умение наносит на 15% больше урона молнией по охлаждённым или замороженным врагам.',
  ],
  [
    'freeze',
    'Freeze|Заморозка',
    ['Frozen', 'Freezing', 'заморозки'],
    /\b(?:freez(?:e|es|ing)|frozen|brittle)\b/i,
    'damage-cold',
    'Cold hits build up Freeze. Stormfrost lets the supported skill build it up 60% faster.|Попадания холодом заполняют шкалу заморозки. С поддержкой Stormfrost связанное умение заполняет её на 60% быстрее.',
    'When a Guardian or boss freeze bar fills, the target becomes Brittle for 5.5 seconds. During that window, hits supported by Frostbreak deal 50% more damage.|Когда шкала заморозки стража или босса заполнится, цель получает состояние Brittle на 5,5 секунды. В это время попадания умением с поддержкой Frostbreak наносят на 50% больше урона.',
  ],
];
export const ailmentPages = [
  ...damagingAilments,
  ...elementalAilments.map(([key, title, aliases, term, damage, effect, example]) => ({
    id: 'ailment-' + key,
    category: 'codex',
    group: 'glossary',
    title,
    aliases,
    keys: aliases.join(' '),
    recipe: title.split('|')[0],
    imageSrc: './currency/oathshard.png',
    headings: ['Effect|Эффект', 'Support gem interaction|Эффект камня поддержки'],
    paragraphs: [effect, example],
    related: [damage],
    damageTables: combatSourceTables(term, null, key),
  })),
];
export const dotDetails = {
  headings: [
    'Ticks|Тики',
    'Scaling|Как усилить урон',
    ...damagingAilments.map((page) => page.title),
  ],
  paragraphs: [
    'Poison, Ignite and Bleed deal damage in ticks. Ticks do not trigger on-hit effects or leech.|Отравление, поджог и кровотечение наносят урон тиками. Тики не активируют эффекты при попадании и похищение.',
    'Damage over time and the corresponding ailment modifiers increase tick damage. Critical strikes do not directly increase it.|Модификаторы периодического урона и соответствующего состояния усиливают тики. Критический удар сам по себе их не усиливает.',
    ...damagingAilments.map((page) => page.paragraphs[1]),
  ],
  imageSrc: './currency/oathshard.png',
  damageTables: combatSourceTables(/\bdamage over time\b/i),
};
