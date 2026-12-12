const localized = (...texts) => texts.join('|');

export const patch112GuardianLife = localized(
  'From Rupture Level 55, Guardians have about 1.4–1.7× their previous life and Gate bosses gain more.',
  'С Rupture Level 55 у Стражей примерно в 1,4–1,7 раза больше здоровья, у боссов Врат прибавка выше.',
  'Rupture Level 55 起，守护者生命约为原来的 1.4–1.7 倍，关门首领增幅更大。',
  'Rupture Level 55부터 수호자 생명력이 이전의 약 1.4–1.7배로 늘고 관문 보스는 더 크게 늘어납니다.',
);

export const patch112GuardianGateEnrage = localized(
  'Guardians enrage after 120 seconds and Gate bosses after 150 seconds.',
  'Стражи впадают в ярость через 120 с, боссы Врат через 150 с.',
  '守护者在 120 秒狂暴，关门首领在 150 秒狂暴。',
  '수호자는 120초, 관문 보스는 150초에 격노합니다.',
);

export const patch112PinnacleLife = localized(
  'Pinnacle bosses have 2.5× the life of a same-level Guardian, up from 1.5×. They enrage after 180 seconds.',
  'У Pinnacle-боссов в 2,5 раза больше здоровья, чем у Стража того же уровня. Было 1,5. Ярость наступает через 180 с.',
  'Pinnacle 首领生命从同级守护者的 1.5 倍提高到 2.5 倍，180 秒后狂暴。',
  'Pinnacle 보스의 생명력은 같은 레벨 수호자의 1.5배에서 2.5배로 늘었으며, 180초에 격노합니다.',
);

export const patch112ForgeGold = localized(
  'The Forge gold fee triples, and each later craft on the same item costs 6% more gold than the previous one.',
  'Плата за крафт в Forge в золоте выросла втрое. Каждый следующий крафт на том же предмете требует на 6% больше золота, чем предыдущий.',
  'Forge 制作所需金币增至三倍。同一物品每次后续制作所需金币比上一次多 6%。',
  'Forge 제작 골드 비용이 세 배로 늘고, 같은 아이템의 후속 제작에는 직전보다 골드가 6% 더 듭니다.',
);

export const patch112 = {
  title:
    'Patch 112 · Defence, bosses & Oathkin|Patch 112 · Защита, боссы и Oathkin|补丁 112 · 防御、首领与 Oathkin|패치 112 · 방어, 보스, Oathkin',
  summary: localized(
    'Block and evasion matter against more Guardian attacks, high-tier regular hits are weaker, and bosses have more life. Oathkin lets a bow attack leave an archer behind while you move.',
    'Блок и уклонение работают против большего числа атак Стражей, обычные удары на высоких Riven Tier ослаблены, а у боссов больше здоровья. Oathkin призывает лучника, который стреляет, пока ты двигаешься.',
    '格挡和闪避对更多守护者攻击生效，高阶普通攻击变弱，首领生命增加。Oathkin 可召唤一名在你移动时射击的弓手。',
    '더 많은 수호자 공격에 방패 막기와 회피가 적용되고, 높은 단계의 일반 공격은 약해지며, 보스 생명력은 늘어납니다. Oathkin은 이동 중에 사격하는 궁수를 부릅니다.',
  ),
  source: localized(
    'Summary of the supplied Patch 112 developer notes. The public 111 → 112 game-table comparison is separate; these are not combat measurements.',
    'Пересказ предоставленных заметок разработчика к патчу 112. Открытые таблицы 111 → 112 сравниваются отдельно. Это не замеры в бою.',
    '根据提供的开发者补丁 112 说明整理。公开的 111 → 112 游戏表格另行比较，未实测战斗伤害。',
    '제공된 개발자의 패치 112 노트를 요약했습니다. 공개 게임 데이터의 111 → 112 비교는 별도이며 전투 피해는 실측하지 않았습니다.',
  ),
  sections: [
    [
      'Defence|Защита|防御|방어',
      [
        localized(
          'Above Riven Tier 50, only attacks with a ground warning get the tier damage bonus. Regular hits deal about 24% less damage at Tier 75 and 43% less at Tier 100.',
          'Выше Riven Tier 50 бонус урона за тир получают только атаки с предупреждением на земле. Обычные удары слабее примерно на 24% на Tier 75 и на 43% на Tier 100.',
          'Riven Tier 50 以上，只有带地面预警的攻击获得阶级伤害加成。普通攻击在 75 阶约弱 24%，在 100 阶约弱 43%。',
          'Riven Tier 50을 넘으면 바닥 경고가 있는 공격에만 단계 피해 보너스가 적용됩니다. 일반 타격 피해는 75단계에서 약 24%, 100단계에서 약 43% 줄어듭니다.',
        ),
        localized(
          'Block and evasion now reduce part of a warned Guardian hit; 75% block is given as an example of about 26% less damage. Unwarned attacks such as sprays and Whirlwind also respect both defences. From Rupture Level 150, sprays, orbs and rocks no longer deal full boss-blow damage.',
          'Блок и уклонение теперь частично снижают урон предупреждённого удара Стража. Пример из заметок: 75% блока дают примерно на 26% меньше урона. Эти защиты работают и против атак без предупреждения, таких как брызги и Whirlwind. С Rupture Level 150 брызги, сферы и камни больше не бьют как полноценный удар босса.',
          '格挡和闪避现在可减免部分带预警的守护者重击。说明中的例子是 75% 格挡约减伤 26%。喷射和 Whirlwind 等无预警攻击也受这两种防御影响。Rupture Level 150 起，喷射、法球和岩石不再造成首领重击的全额伤害。',
          '막기와 회피가 예고된 수호자 강타의 피해를 일부 줄입니다. 노트의 예시는 막기 75%에서 피해 약 26% 감소입니다. 분사나 Whirlwind처럼 예고가 없는 공격에도 두 방어가 적용됩니다. Rupture Level 150부터 분사, 구체, 돌은 보스 강타만큼 피해를 주지 않습니다.',
        ),
        localized(
          'The death screen names the killing attack. Rupture Map shows your effective resistances in that map.',
          'Экран смерти называет добившую атаку, а карточка Rupture Map показывает действующие сопротивления на карте.',
          '死亡界面会标出致死攻击。Rupture Map 卡片显示地图内的实际抗性。',
          '사망 화면에 캐릭터를 쓰러뜨린 공격의 이름이 표시됩니다. Rupture Map 카드에는 해당 지도에서의 실제 저항이 표시됩니다.',
        ),
      ],
    ],
    [
      'Bosses and monsters|Боссы и монстры|首领与怪物|보스와 몬스터',
      [
        patch112GuardianLife,
        patch112GuardianGateEnrage,
        patch112PinnacleLife,
        localized(
          'From Rupture Level 31 the stated target for a ready build is about one hit for normal monsters and five for magic ones. At Riven Tier 100 a random rare has about one twelfth of its old life; Sigil, Torment, Core and event monsters are unchanged. The first ten Ruptures unlock one by one, and enemies and Guardians in Levels 1–20 have more life.',
          'С Rupture Level 31 ориентир для готового билда: около одного удара по обычному монстру и пяти по магическому. На Riven Tier 100 у случайного редкого примерно 1/12 прежнего здоровья; монстры Sigil, Torment, Core и событий не ослаблены. Первые десять разломов открываются по одному, а на уровнях 1–20 у монстров и Стражей больше здоровья.',
          'Rupture Level 31 起，成型配装的目标约为一击击杀普通怪、五击击杀魔法怪。Riven Tier 100 随机稀有怪的生命约为原来的 1/12；Sigil、Torment、Core 和活动怪物不变。前十个裂隙逐一开放，1–20 级怪物和守护者生命提高。',
          'Rupture Level 31부터 갖춰진 빌드를 기준으로 일반 몬스터는 약 한 번, 마법 몬스터는 약 다섯 번 타격하면 쓰러지는 것이 목표입니다. Riven Tier 100의 무작위 희귀 몬스터 생명력은 이전의 약 1/12이며 Sigil, Torment, Core, 이벤트 몬스터는 그대로입니다. 처음 열 개의 균열은 하나씩 열리고 1–20레벨의 몬스터와 수호자 생명력이 늘었습니다.',
        ),
      ],
    ],
    [
      'Gold and loot|Золото и добыча|金币与掉落|골드와 전리품',
      [
        localized(
          'Monsters and pots drop about 25% less gold, but Guardian gold is unchanged. Gemwright skill gems cost about 1,700 gold early and 4,900 later.',
          'Из монстров и горшков выпадает примерно на 25% меньше золота, награда Стража не изменилась. Камни у Gemwright стоят около 1 700 золота в начале и 4 900 позже.',
          '怪物和罐子的金币约少 25%，守护者金币不变。Gemwright 技能宝石前期约 1,700 金币，后期约 4,900。',
          '몬스터와 항아리의 골드는 약 25% 줄고 수호자 골드는 그대로입니다. Gemwright 스킬 젬은 초반 약 1,700골드, 후반 약 4,900골드입니다.',
        ),
        patch112ForgeGold,
        localized(
          'Red items are rarer, around one an hour early on. The early first red and rewards at Rupture Levels 50, 100, 150, 200 and each Warden’s first kill remain. Hobb charges twice as much gold for reds. At Rupture Levels 10–99 unique monsters drop a rare one time in four instead of one in two.',
          'Красные предметы встречаются реже, в начале ориентир около одного в час. Ранний первый красный, награды на Rupture Level 50, 100, 150, 200 и за первое убийство каждого Warden остаются. У Hobb красные стоят вдвое дороже. На Rupture Level 10–99 с уникального монстра редкий предмет падает в одном случае из четырёх вместо одного из двух.',
          '红装更稀有，前期约每小时一件。早期首次红装、Rupture Level 50、100、150、200 及每位 Warden 首杀的奖励保留。Hobb 的红装价格翻倍。Rupture Level 10–99 的独特怪物掉落稀有物品的概率由 1/2 降至 1/4。',
          '붉은 아이템은 초반에 약 한 시간에 하나로 희귀해집니다. 초반 첫 붉은 아이템과 Rupture Level 50, 100, 150, 200 및 각 Warden의 첫 처치 보상은 유지됩니다. Hobb의 붉은 아이템 가격은 두 배입니다. Rupture Level 10–99의 고유 몬스터가 희귀 아이템을 떨어뜨릴 확률은 1/2에서 1/4로 줄었습니다.',
        ),
      ],
    ],
    [
      'Classes and gems|Классы и камни|职业与宝石|직업과 젬',
      [
        localized(
          'Ranger: at high gem levels Split Shot and Lightning Arrow hit about 60% harder, and Rain of Arrows about 50%. Bow-fired Caustic Arrow is about 25% stronger. Piercing Shot draws slower but hits harder; Lightning Arrow chains once more. Oathkin supports a bow attack: for 4 seconds an ember archer fires the linked skill while you move, at 30% of your attack speed.',
          'Рейнджер: на высоких уровнях камней Split Shot и Lightning Arrow бьют примерно на 60% сильнее, Rain of Arrows на 50%. Caustic Arrow при выстреле из лука сильнее примерно на 25%. Piercing Shot медленнее натягивает лук, но бьёт сильнее; у Lightning Arrow на один переход больше. Oathkin поддерживает атаку луком: 4 секунды лучник стреляет связанным навыком, пока ты двигаешься, с 30% твоей скорости атаки.',
          '游侠：高等级 Split Shot 和 Lightning Arrow 伤害约增 60%，Rain of Arrows 约增 50%。用弓施放的 Caustic Arrow 约增强 25%。Piercing Shot 拉弓变慢但伤害更高，Lightning Arrow 多连锁一次。弓攻击辅助 Oathkin 召唤余烬弓手，持续 4 秒；你移动时它以你 30% 的攻击速度发射相连技能。',
          '레인저: 높은 젬 레벨에서 Split Shot과 Lightning Arrow 피해는 약 60%, Rain of Arrows는 약 50% 증가합니다. 활로 쏜 Caustic Arrow는 약 25% 강해집니다. Piercing Shot은 시위 당기는 시간이 늘고 더 강해지며, Lightning Arrow는 한 번 더 연쇄됩니다. 활 공격 보조 Oathkin은 4초 동안 이동 중 연결 스킬을 내 공격 속도의 30%로 쏘는 궁수를 부릅니다.',
        ),
        localized(
          'Warrior: Ground Slam hits more than twice as hard at high gem levels. Necromancer: Endless Legion falls from 40% to 20% more minion damage and Grave Call cooldown goes from 2 to 6 seconds. Zombies and Skeletal Mages hit 30% harder, Skeleton Warriors 25%, and high-level Death Coil about 50%. Unholy Void accepts Affliction.',
          'Воин: Ground Slam на высоких уровнях камня бьёт более чем вдвое сильнее. Некромант: множитель урона прислужников Endless Legion снижен с 40% до 20%, откат Grave Call вырос с 2 до 6 с. Зомби и Skeletal Mages бьют на 30% сильнее, Skeleton Warriors на 25%, Death Coil на высоких уровнях примерно на 50%. Unholy Void теперь принимает Affliction.',
          '战士：高等级 Ground Slam 伤害超过原来的两倍。死灵法师：Endless Legion 的召唤物伤害乘区由 40% 降至 20%，Grave Call 冷却由 2 秒延长至 6 秒。僵尸和 Skeletal Mages 伤害增 30%，Skeleton Warriors 增 25%，高等级 Death Coil 约增 50%。Unholy Void 可连接 Affliction。',
          '전사: 높은 젬 레벨에서 Ground Slam 피해가 두 배 넘게 늘어납니다. 강령술사: Endless Legion의 소환수 피해 증폭은 40%에서 20%로 줄고 Grave Call 재사용 대기시간은 2초에서 6초로 늘어납니다. 좀비와 Skeletal Mages는 30%, Skeleton Warriors는 25%, 고레벨 Death Coil은 약 50% 강해집니다. Unholy Void에 Affliction을 연결할 수 있습니다.',
        ),
        localized(
          'Paladin: The Kindled Ward now grants 1.2–1.6% faster Pyre of Faith per 1% block, down from 2.5–3.5%. Holy Elementals hit 25% harder and high-level Orbiting Hammers about 35% harder. Samurai: Still Water 25% → 15%; Moonlit Stance and Petal Storm 15% → 10%. Mage: Unwritten Page 30% → 20% more spell damage; Voice of the Storm 50% → 35%.',
          'Паладин: The Kindled Ward ускоряет Pyre of Faith на 1,2–1,6% за 1% блока вместо 2,5–3,5%. Holy Elementals бьют на 25% сильнее, Orbiting Hammers на высоких уровнях примерно на 35%. Самурай: Still Water 25% → 15%; Moonlit Stance и Petal Storm 15% → 10%. Маг: множитель урона заклинаний Unwritten Page 30% → 20%; Voice of the Storm 50% → 35%.',
          '圣骑士：The Kindled Ward 每 1% 格挡使 Pyre of Faith 加快 1.2–1.6%，原为 2.5–3.5%。Holy Elementals 伤害增 25%，高等级 Orbiting Hammers 约增 35%。武士：Still Water 25% → 15%，Moonlit Stance 和 Petal Storm 15% → 10%。法师：Unwritten Page 法术伤害乘区 30% → 20%，Voice of the Storm 50% → 35%。',
          '성기사: The Kindled Ward가 막기 1%당 Pyre of Faith를 1.2–1.6% 빠르게 합니다. 이전에는 2.5–3.5%였습니다. Holy Elementals는 25%, 고레벨 Orbiting Hammers는 약 35% 강해집니다. 사무라이: Still Water 25% → 15%, Moonlit Stance와 Petal Storm 15% → 10%. 마법사: Unwritten Page 주문 피해 증폭 30% → 20%, Voice of the Storm 50% → 35%.',
        ),
        localized(
          'Off-class skills no longer have a damage penalty. Steadfast Heart replaces the centre of the passive tree: 10% increased Life and +8% Elemental Resistances. Existing allocations stay connected.',
          'Навыки других классов больше не получают штраф к урону. В центре дерева теперь Steadfast Heart: 10% increased Life и +8% к сопротивлениям стихиям. Взятые узлы остаются связанными.',
          '跨职业技能不再降低伤害。天赋树中心改为 Steadfast Heart：生命提高 10%，元素抗性 +8%。已分配节点仍保持连接。',
          '다른 직업의 스킬에 피해 불이익이 사라집니다. 패시브 트리 중앙은 Steadfast Heart로 바뀝니다. 생명력 10% 증가, 원소 저항 +8%이며 기존 노드는 연결을 유지합니다.',
        ),
      ],
    ],
    [
      'Fixes|Исправления|修复|수정',
      [
        localized(
          'Co-op fixes cover high-level heroes joining, friends staying together through map changes and parties stuck after Guardians. Movement skills land where aimed, and the Rupture bar keeps progress when a magic or rare dies last.',
          'В кооперативе исправили подключение высокоуровневых героев, переходы между картами и зависание группы после Стража. Навыки перемещения попадают туда, куда направлены. Шкала Rupture сохраняет прогресс, если последним погибает магический или редкий монстр.',
          '联机修复涵盖高等级角色加入、换图掉队和守护者战后队伍卡住。位移技能在指定地点落下；魔法或稀有怪最后死亡时裂隙进度不再丢失。',
          '협동에서 고레벨 캐릭터 참가, 지도 전환 중 파티 유지, 수호자 처치 후 멈춤을 수정했습니다. 이동 스킬은 조준 위치에 도착하며 마지막에 마법 또는 희귀 몬스터가 죽어도 균열 진행도가 유지됩니다.',
        ),
        localized(
          'Seal of the Iaido Master crit works with Sure Strike. Shift-click an item in the stash to link it in chat.',
          'Крит Seal of the Iaido Master работает с Sure Strike. Shift+клик по предмету в тайнике добавляет ссылку в чат.',
          'Seal of the Iaido Master 的暴击现在与 Sure Strike 正常配合。按住 Shift 点击仓库物品可将链接发到聊天。',
          'Seal of the Iaido Master의 치명타가 Sure Strike와 정상적으로 작동합니다. 보관함 아이템을 Shift-클릭하면 채팅에 링크할 수 있습니다.',
        ),
      ],
    ],
  ],
};
