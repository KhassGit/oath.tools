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
    'Summary of the supplied Patch 110 launch announcement, not the full notes. Public game tables are compared separately; combat was not measured.',
    'Пересказ присланного анонса Patch 110, не полный патчноут. Таблицы игры сравниваются отдельно; урон в бою не замерялся.',
    '根据提供的补丁 110 上线公告整理，并非完整更新说明。公开游戏数据单独比较，未实测战斗伤害。',
    '전달받은 패치 110 출시 공지를 요약했습니다. 전체 패치 노트는 아니며, 공개 게임 데이터는 별도로 비교했고 전투 피해는 실측하지 않았습니다.',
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
          'Armour reduces damage from normal hits again. The announcement describes this as a bug fix, not a balance change.',
          'Броня снова снижает урон от обычных попаданий. В анонсе это исправление ошибки, а не правка баланса.',
          '护甲恢复对普通命中的减伤。公告将其列为问题修复，而非平衡调整。',
          '방어도가 다시 일반 명중 피해를 줄입니다. 공지에서는 밸런스 조정이 아닌 버그 수정으로 설명합니다.',
        ),
        localized(
          'The Cube no longer consumes a Core Touched rare when binding a Vow. Item comparison checks whether the selected skill can use the weapon. Your auras and footsteps are visible on Low effects.',
          'Куб больше не расходует редкий предмет Core Touched при привязке клятвы. Сравнение предметов учитывает, может ли выбранное умение использовать оружие. Свои ауры и следы видны даже на низких настройках эффектов.',
          '绑定誓言时，方块不再消耗 Core Touched 稀有物品。装备对比会检查技能能否使用该武器。低特效设置下也能看到自己的光环和脚步效果。',
          '맹세를 결속할 때 큐브가 Core Touched 희귀 아이템을 소모하지 않습니다. 아이템 비교가 스킬의 무기 사용 가능 여부를 확인합니다. 낮은 효과 품질에서도 자신의 오라와 발자국이 보입니다.',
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
    ].map(([before, after]) => ({
      term: after,
      aspect: 'Name|Название|名称|이름',
      before,
      after,
      kind: 'change',
    })),
  ],
};
