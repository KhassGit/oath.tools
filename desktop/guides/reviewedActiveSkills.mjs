// Description-only reference from the official immutable Patch 114 skills table.
// Keep local game descriptions and other archived card values independent.
const build114 =
  'Description from Patch 114|Описание из патча 114|描述来源：补丁 114|패치 114 설명';
const golemRule = [
  'You can have one of each kind by default. Legion of One and items can raise the limit. Golems of the same kind grant only one blessing.',
  'По умолчанию можно призвать по одному голему каждого вида. Legion of One и предметы могут поднять лимит. Големы одного вида дают только одно благословение.',
  '默认每种魔像可召唤一只。Legion of One 和装备可提高上限。同种魔像只提供一份祝福。',
  '기본적으로 종류마다 골렘을 하나씩 소환할 수 있습니다. Legion of One과 아이템으로 한도를 높일 수 있습니다. 같은 종류의 골렘은 축복을 하나만 제공합니다.',
];

const descriptions = {
  summon_bone_golem: [
    'Summons a Grave Golem that can take hits. Near it, regenerate up to 1% Life per second; the golem takes up to 15% of each hit that would damage you.',
    'Призывает могильного голема, который принимает удары. Рядом с ним восстанавливается до 1% здоровья в секунду, а голем принимает до 15% урона каждого попадания по вам.',
    '召唤可承受打击的墓穴魔像。在它附近每秒回复至多 1% 生命；它会为你承受每次命中至多 15% 的伤害。',
    '공격을 받아낼 수 있는 무덤 골렘을 소환합니다. 근처에서는 초당 생명력을 최대 1% 회복하며, 적중으로 받는 피해의 최대 15%를 골렘이 대신 받습니다.',
  ],
  summon_flame_golem: [
    'Summons a Flame Golem that can take hits. Near it, your minions deal up to 12.5% more damage and killed enemies burst for up to 6% of their Life.',
    'Призывает огненного голема, который принимает удары. Рядом с ним приспешники наносят до 12,5% больше урона, а убитые враги взрываются, нанося урон до 6% своего здоровья.',
    '召唤可承受打击的火焰魔像。在它附近，召唤物伤害总增至多 12.5%，被击杀的敌人爆炸，伤害至多为其生命值的 6%。',
    '공격을 받아낼 수 있는 화염 골렘을 소환합니다. 근처에서는 소환수의 피해가 최대 12.5% 증폭되고, 처치된 적이 폭발해 자신의 생명력의 최대 6%만큼 피해를 줍니다.',
  ],
  summon_ice_golem: [
    'Summons an Ice Golem that can take hits. Near it, gain up to 31% more Armour against hits. Enemies are Chilled by up to 15% and deal up to 8% less damage, with half the effect on Guardians.',
    'Призывает ледяного голема, который принимает удары. Рядом с ним до 31% больше брони против попаданий. Враги охлаждаются до 15% и наносят до 8% меньше урона; на Стражах эффект вдвое слабее.',
    '召唤可承受打击的寒冰魔像。在它附近，抵挡命中的护甲总增至多 31%。敌人受到至多 15% 的冰缓，伤害总降至多 8%，对守护者效果减半。',
    '공격을 받아낼 수 있는 얼음 골렘을 소환합니다. 근처에서는 적중에 대한 방어도가 최대 31% 증폭됩니다. 적은 최대 15% 냉각되고 피해가 최대 8% 감폭되며, 수호자에게는 효과가 절반입니다.',
  ],
  summon_storm_golem: [
    'Summons a Storm Golem that can take hits. Near it, your minions move and attack up to 15% faster. Enemies hit are Shocked and take up to 10% more damage.',
    'Призывает грозового голема, который принимает удары. Рядом с ним приспешники двигаются и атакуют до 15% быстрее. Попадания накладывают шок, из-за которого враги получают до 10% больше урона.',
    '召唤可承受打击的风暴魔像。在它附近，召唤物的移动和攻击速度至多加快 15%。被命中的敌人感电，受到的伤害总增至多 10%。',
    '공격을 받아낼 수 있는 폭풍 골렘을 소환합니다. 근처에서는 소환수의 이동 및 공격 속도가 최대 15% 빨라집니다. 적중당한 적은 감전되어 받는 피해가 최대 10% 증폭됩니다.',
  ],
  summon_venom_golem: [
    'Summons a Venom Golem that can take hits. Near it, enemies take up to 2% more damage; hits against them gain up to +20% Poison chance.',
    'Призывает ядовитого голема, который принимает удары. Рядом с ним враги получают до 2% больше урона, а попадания по ним получают до +20% к шансу отравить.',
    '召唤可承受打击的剧毒魔像。在它附近，敌人受到的伤害总增至多 2%，命中这些敌人时中毒几率至多提高 20 个百分点。',
    '공격을 받아낼 수 있는 맹독 골렘을 소환합니다. 근처의 적이 받는 피해가 최대 2% 증폭되고, 해당 적 적중 시 중독 확률이 최대 20%p 증가합니다.',
  ],
  rending_slam: [
    'Slam a two-handed weapon to send a shockwave toward the cursor, hitting enemies in its path. Adds 3.5% of maximum Life to base damage.',
    'Удар двуручным оружием посылает к курсору волну, которая задевает врагов на пути. К базовому урону добавляется 3,5% максимального здоровья.',
    '用双手武器猛击，向光标方向发出冲击波，命中沿途敌人。将最大生命值的 3.5% 加入基础伤害。',
    '양손 무기로 내려쳐 커서 방향으로 충격파를 보내 경로상의 적을 적중시킵니다. 최대 생명력의 3.5%를 기본 피해에 더합니다.',
  ],
};

export function wikiActiveEntries(entries, installedBuild) {
  if (Number.isSafeInteger(installedBuild)) return entries;
  return entries.map((entry) => {
    const text = Object.hasOwn(descriptions, entry.id) && descriptions[entry.id];
    if (!text) return entry;
    const desc = (
      entry.id.startsWith('summon_') ? text.map((s, i) => s + ' ' + golemRule[i]) : text
    ).join('|');
    return { ...entry, desc, descriptionSourceLabel: build114 };
  });
}
