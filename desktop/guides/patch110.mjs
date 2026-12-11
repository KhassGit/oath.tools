const localized = (...texts) => texts.join('|');

export const patch110 = {
  title:
    'Patch 110 · Number scale, armour & co-op|Patch 110 · Шкала чисел, броня и кооператив|补丁 110 · 数值显示、护甲与联机|패치 110 · 수치 표기, 방어도 및 협동',
  summary: localized(
    'Damage, DPS and Life are displayed at roughly 50 times their previous values. The scale change does not make heroes stronger or change difficulty. The patch also restores Armour against normal hits.',
    'Отображаемые урон, DPS и здоровье выросли примерно в 50 раз. Смена шкалы не усиливает героя и не меняет сложность. Патч также восстанавливает работу брони против обычных попаданий.',
    '伤害、DPS 和生命的显示数值约为此前的 50 倍。这次换算不提高角色强度，也不改变难度。补丁还修复了护甲对普通命中的减伤。',
    '피해량, DPS, 생명력 표시 수치가 이전의 약 50배가 됩니다. 표기 단위 변경으로 캐릭터가 강해지거나 난이도가 달라지는 것은 아닙니다. 일반 명중에 방어도가 적용되지 않던 문제도 수정되었습니다.',
  ),
  source: localized(
    'Summary of the launch announcement and the build 110 in-game notes reproduced by Broken Muffin. The public game-table comparison is separate; combat was not measured.',
    'Пересказ анонса и игровых заметок сборки 110, опубликованных Broken Muffin. Открытые таблицы игры сравниваются отдельно; урон в бою не замерялся.',
    '根据上线公告及 Broken Muffin 转录的 110 版游戏内更新说明整理。公开游戏数据单独比较，未实测战斗伤害。',
    '출시 공지와 Broken Muffin이 옮긴 빌드 110의 게임 내 패치 노트를 요약했습니다. 공개 게임 데이터 비교는 별도이며 전투 피해는 실측하지 않았습니다.',
  ),
  sections: [
    [
      'Number scale|Шкала чисел|数值显示|수치 표기',
      [
        localized(
          'Damage, DPS and Life now use the same display scale as items. They read about 50 times higher; this is not a damage or Life buff. Do not compare the displayed values across the two scales as if they were on the same scale.',
          'Урон, DPS и здоровье теперь отображаются в той же шкале, что и числа на предметах. Значения примерно в 50 раз больше, но это не баф урона или здоровья. Не сравнивайте цифры из старой и новой шкалы напрямую.',
          '伤害、DPS 和生命现在使用与物品一致的显示尺度。数值约大 50 倍，并非伤害或生命增强。不要直接比较两套显示尺度中的数值。',
          '피해량, DPS, 생명력이 아이템과 같은 단위로 표시됩니다. 숫자는 약 50배 커지지만 피해나 생명력이 상향된 것은 아닙니다. 변경 전후의 표시 수치를 그대로 비교하지 마세요.',
        ),
      ],
    ],
    [
      'Guide and names|Руководство и названия|指南与名称|가이드와 이름',
      [
        localized(
          'The build-strength Guide now gives benchmarks from Rupture Level 50 to Riven Tier 100. The Guide also covers Vows, the Red Forge location, Dwarven Carving and Dwarven Mending recipes, and extra sockets.',
          'В Руководстве появились ориентиры силы билда от Rupture Level 50 до Riven Tier 100. Также объяснили клятвы, расположение Red Forge, рецепты Dwarven Carving и Dwarven Mending и дополнительные гнёзда.',
          '构筑强度指南新增从 Rupture Level 50 到 Riven Tier 100 的参考值，并介绍誓言、Red Forge 的位置、Dwarven Carving 和 Dwarven Mending 配方及额外插槽。',
          '빌드 강도 가이드에 Rupture Level 50부터 Riven Tier 100까지의 기준값이 추가되었습니다. 맹세, Red Forge 위치, Dwarven Carving 및 Dwarven Mending 제작법, 추가 소켓도 설명합니다.',
        ),
        localized(
          'Three renames from the announcement: Forge Potential is now Mettle, Winter Orb is now Rime Orb, and Facebreaker gloves are now Bare Oath.',
          'Три переименования из анонса: Forge Potential → Mettle, Winter Orb → Rime Orb, перчатки Facebreaker → Bare Oath.',
          '公告列出三处更名：Forge Potential 改为 Mettle，Winter Orb 改为 Rime Orb，Facebreaker 手套改为 Bare Oath。',
          '공지에 나온 이름 변경 세 가지: Forge Potential은 Mettle로, Winter Orb는 Rime Orb로, Facebreaker 장갑은 Bare Oath로 변경되었습니다.',
        ),
        localized(
          'The full in-game notes also list eight skill and support renames. Search either name; the table below lists name changes, not damage changes.',
          'В полных игровых заметках есть ещё восемь переименований умений и камней поддержки. Искать можно по любому названию. В таблице ниже указаны новые имена, а не изменения урона.',
          '完整的游戏内说明还列出八处技能和辅助宝石更名。新旧名称均可搜索。下表记录的是名称变化，不是伤害变化。',
          '게임 내 전체 패치 노트에는 스킬과 보조 젬 이름 변경이 여덟 건 더 있습니다. 이전 이름과 새 이름 모두 검색할 수 있으며, 아래 표는 피해량 변경이 아닌 이름 변경을 기록합니다.',
        ),
      ],
    ],
    [
      'Fixes|Исправления|修复|수정',
      [
        localized(
          'A new hero who joins a friend before finishing the tutorial now arrives with their weapon equipped.',
          'Новый герой больше не остаётся без оружия, если присоединяется к другу до конца обучения.',
          '新角色在完成教程前加入好友的游戏时，现在会带上已装备的武器。',
          '튜토리얼을 마치기 전에 친구 게임에 참가한 새 캐릭터도 이제 무기를 장착한 상태로 들어옵니다.',
        ),
        localized(
          'Armour protects against normal hits again. A rule for warned boss attacks had also been applied to large ordinary hits.',
          'Броня снова защищает от обычных попаданий. Правило для атак боссов с предупреждением ошибочно применялось и к сильным обычным ударам.',
          '护甲恢复对普通命中的减伤。此前仅针对首领预警攻击的规则也被错误地用于伤害较高的普通命中。',
          '방어도가 다시 일반 명중 피해를 줄입니다. 예고가 있는 보스 공격에만 적용할 규칙이 강한 일반 공격에도 적용되던 문제를 수정했습니다.',
        ),
        localized(
          'Vowbinding in the Cube now adds a Vow to a Marked red using a Core Touched rare from the same slot. Previously this combination spent the rare without adding the Vow.',
          'Куб теперь добавляет клятву красному уникальному предмету с Меткой (Marked), если донор — редкий предмет Core Touched из того же слота. Раньше в этой комбинации редкий предмет расходовался, а клятва не добавлялась.',
          '方块现在能将同部位 Core Touched 稀有物品的词条作为誓言绑定到带印记（Marked）的红装上。此前这个组合会消耗稀有物品，却不添加誓言。',
          '큐브에서 같은 슬롯의 Core Touched 희귀 아이템을 써서 표식(Marked)이 있는 붉은 아이템에 맹세를 추가할 수 있습니다. 이전에는 이 조합에서 희귀 아이템만 소모되고 맹세는 추가되지 않았습니다.',
        ),
        localized(
          'Item comparison checks whether the selected skill can use the weapon. Your auras and footsteps are visible on Low effects.',
          'Сравнение предметов учитывает, может ли выбранное умение использовать оружие. Свои ауры и следы видны даже на низких настройках эффектов.',
          '装备对比会检查技能能否使用该武器。低特效设置下也能看到自己的光环和脚步效果。',
          '아이템 비교가 스킬의 무기 사용 가능 여부를 확인합니다. 낮은 효과 품질에서도 자신의 오라와 발자국이 보입니다.',
        ),
        localized(
          'The death screen identifies the hit that killed you and shows the combined damage when hits land together.',
          'На экране смерти теперь видно, какой удар добил героя, и суммарный урон от одновременных попаданий.',
          '死亡界面现在会指出致命一击，并显示同时命中的合计伤害。',
          '사망 화면이 실제로 캐릭터를 쓰러뜨린 공격을 알려 줍니다. 여러 공격이 동시에 들어오면 합산 피해를 표시합니다.',
        ),
      ],
    ],
    [
      'Tooltips and damage attribution|Подсказки и учёт урона|提示与伤害归属|툴팁과 피해 집계',
      [
        localized(
          'The Mirror Oath tooltip clarifies that it copies the other ring’s modifiers at half strength, including Vows, but excludes skill levels and bonuses such as extra projectiles or totems.',
          'Подсказка Mirror Oath уточняет: свойства второго кольца, включая клятвы, копируются с половинной силой. Уровни умений и бонусы вроде дополнительных снарядов или тотемов не копируются.',
          'Mirror Oath 的提示说明：以一半数值复制另一枚戒指的词条，包括誓言；不复制技能等级以及额外投射物、图腾等加成。',
          'Mirror Oath 툴팁에 다른 반지의 속성을 절반의 효과로 복사한다고 명시됩니다. 맹세는 포함되지만 스킬 레벨이나 추가 투사체, 토템 같은 보너스는 제외됩니다.',
        ),
        localized(
          'The Training Post now includes minion and totem ailment ticks in the minion share. The skill tooltip DPS also includes applicable skill-specific item modifiers and item modifiers against shocked, burning, or chilled enemies.',
          'На тренировочном манекене тики состояний от приспешников и тотемов теперь входят в долю приспешников. DPS в подсказке умения учитывает подходящие свойства предметов для этого умения и бонусы против врагов под шоком, горением или охлаждением.',
          '训练桩现在把召唤物和图腾造成的异常状态持续伤害计入召唤物占比。技能提示的 DPS 也会计入适用的技能专属装备词条，以及针对感电、燃烧或冰缓敌人的装备词条。',
          '훈련장에서 소환수와 토템의 상태 이상 틱 피해를 소환수의 피해 비중에 포함합니다. 스킬 툴팁 DPS는 해당 스킬에 적용되는 아이템 속성과 감전, 연소, 냉각 중인 적에게 적용되는 아이템 속성도 반영합니다.',
        ),
      ],
    ],
  ],
  comparisons: [
    {
      term: 'Damage, DPS & Life',
      aspect: 'Display scale|Шкала отображения|显示尺度|표시 단위',
      before: '1×',
      after: '≈50×',
      kind: 'change',
      note: 'Display only, not a buff.|Только отображение, не баф.|仅改变显示，并非增强。|표기만 변경되며 상향이 아닙니다.',
    },
    ...[
      ['Forge Potential', 'Mettle'],
      ['Winter Orb', 'Rime Orb'],
      ['Facebreaker', 'Bare Oath'],
      ['Blade Vortex', 'Circling Blades', 'blade_vortex'],
      ['Earthshatter', 'Fissure Slam', 'earthshatter'],
      ['Spell Echo', 'Twofold Cast', 'spell_echo'],
      ['Elemental Focus', 'Pure Elements', 'elemental_focus'],
      ['Concentrated Effect', 'Dense Force', 'concentrated'],
      ['Controlled Destruction', 'Measured Ruin', 'controlled_destruction'],
      ['Vicious Projectiles', 'Barbed Shots', 'vicious_projectiles'],
      ['Volatile Dead', 'Ember Dead', 'volatile_dead'],
    ].map(([before, after, id]) => ({
      term: after,
      aspect: 'Name|Название|名称|이름',
      before,
      after,
      kind: 'change',
      note: 'Name only.|Только название.|仅更改名称。|이름만 변경되었습니다.',
      ...(id ? { article: { category: 'gems', id } } : {}),
    })),
  ],
};
