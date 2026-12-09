const localized = (...texts) => texts.join('|');

export const patch109 = {
  title: localized(
    'Patch 109 · Cross-play, Poison & Guardians',
    'Patch 109 · Кроссплей, яд и Стражи',
    '补丁 109 · 跨平台联机、毒素与守护者',
    '패치 109 · 크로스플레이, 독 및 수호자',
  ),
  summary: localized(
    'Steam and Crater players can join by party code. Lightning Arrow and Wheeling Axe gain damage, Venom Golem shifts power from its aura to its hits, and late Guardian attacks hit less hard.',
    'Steam и Crater играют вместе по коду группы. Lightning Arrow и Wheeling Axe усилили, часть силы ауры Venom Golem перенесли в его удары, а поздние Стражи бьют слабее.',
    'Steam 与 Crater 玩家可用队伍代码联机。Lightning Arrow 和 Wheeling Axe 伤害提高，Venom Golem 的部分光环强度转移至自身攻击，后期守护者重击减弱。',
    'Steam과 Crater 플레이어가 파티 코드로 함께 플레이할 수 있습니다. Lightning Arrow와 Wheeling Axe가 강화되고, Venom Golem의 오라 일부가 자체 공격으로 옮겨졌으며, 후반 수호자의 강타가 약해졌습니다.',
  ),
  source: localized(
    'Editorial summary of the supplied Patch 109 notes. Public archive data is compared separately; combat was not measured.',
    'Пересказ присланных заметок Patch 109. Публичные архивы сравниваются отдельно; урон в бою не замерялся.',
    '根据提供的补丁 109 说明整理。公开存档数据单独比较，未实测战斗伤害。',
    '전달받은 패치 109 노트를 요약했습니다. 공개 아카이브 데이터는 별도로 비교했으며 전투 피해는 실측하지 않았습니다.',
  ),
  sections: [
    [
      'Party play|Совместная игра|组队|파티 플레이',
      [
        localized(
          'Steam and Crater can join the same league, or both use offline heroes. Open Social, get your six-letter party code, and have your friend enter it and select Join.',
          'Steam и Crater могут играть в одной лиге или двумя офлайн-героями. В Social нажмите Get my code, передайте другу шесть букв, а он вводит их и нажимает Join.',
          'Steam 与 Crater 玩家可在同一联赛组队，也可双方都用离线角色。打开 Social，获取六字母代码，让好友输入后选择 Join。',
          'Steam과 Crater에서 같은 리그 또는 두 오프라인 영웅으로 함께 플레이할 수 있습니다. Social에서 여섯 글자 코드를 받아 친구가 입력하고 Join을 누르면 됩니다.',
        ),
        localized(
          'Party members see their own skill effects in busy fights, and shrine blessings display above everyone. Templar’s Troth and increased Vow effect now strengthen the Vows you share with allies.',
          'В общем бою каждый видит эффекты своих умений, а благословение святилища видно над всеми. Templar’s Troth и усиление эффекта Vow теперь действуют и на клятвы, переданные союзникам.',
          '混战中队员可看见自己的技能效果，神龛祝福显示在每人头上。Templar’s Troth 和誓言效果提升现也强化分享给队友的誓言。',
          '혼전에서도 각 파티원이 자기 스킬 효과를 보며, 신단 축복은 모두의 머리 위에 표시됩니다. Templar’s Troth와 맹세 효과 증가가 아군에게 공유한 맹세도 강화합니다.',
        ),
      ],
    ],
    [
      'Buffs|Усиления|增强|상향',
      [
        localized(
          'Lightning Arrow deals about 27% more at gem level 12 and 41% more at level 20. Wheeling Axe deals 114% more damage.',
          'Lightning Arrow наносит примерно на 27% больше на 12-м уровне камня и на 41% больше на 20-м. Урон Wheeling Axe вырос на 114%.',
          'Lightning Arrow 在宝石等级 12 时伤害约提高 27%，等级 20 时提高 41%。Wheeling Axe 伤害提高 114%。',
          'Lightning Arrow는 젬 12레벨에서 약 27%, 20레벨에서 41% 더 강합니다. Wheeling Axe 피해는 114% 증가했습니다.',
        ),
        localized(
          'Thousand Feathers now reduces the increased Evasion granted by Dexterity by 25% instead of 50%. The 10% less Attack Speed stays.',
          'Thousand Feathers теперь уменьшает прибавку к уклонению от ловкости на 25% вместо 50%. Штраф 10% less Attack Speed остался.',
          'Thousand Feathers 使敏捷提供的闪避增幅少 25%，此前为 50%；10% 更少攻击速度不变。',
          'Thousand Feathers가 민첩으로 얻는 회피 증가량을 50% 대신 25% 줄입니다. 공격 속도 10% 감폭은 그대로입니다.',
        ),
        localized(
          'The patch notes say Woe of Withering now amplifies Poison ticks even from Physical hits. Its public curse record still describes Poison hits and is unchanged across these two builds.',
          'По патчноуту Woe of Withering теперь усиливает тики яда, включая яд от физических попаданий. Запись проклятия в публичном API не изменилась и всё ещё говорит о попаданиях ядом.',
          '据更新说明，Woe of Withering 现在强化毒素每跳伤害，包括物理命中施加的毒。两个构建的公开诅咒条目未变，仍写的是毒素命中。',
          '노트에 따르면 Woe of Withering이 물리 명중으로 건 독까지 매 틱 강화합니다. 두 빌드의 공개 저주 데이터는 변경되지 않았으며 여전히 독 명중으로 표기합니다.',
        ),
        localized(
          'Venom Golem’s own hits deal 39% more damage.',
          'Собственные удары Venom Golem наносят на 39% больше урона.',
          'Venom Golem 自身的命中伤害提高 39%。',
          'Venom Golem 자체 명중 피해가 39% 증가했습니다.',
        ),
      ],
    ],
    [
      'Nerfs|Ослабления|削弱|하향',
      [
        localized(
          'Near Venom Golem, foes now take up to 2% more damage instead of 7.5%. The aura still grants up to +20 percentage points of Poison chance on hits against them.',
          'Рядом с Venom Golem враги теперь получают до 2% дополнительного урона вместо 7,5%. Аура по-прежнему даёт до +20 п.п. к шансу отравить их попаданием.',
          'Venom Golem 附近的敌人最多额外承受 2% 伤害，此前为 7.5%。命中这些敌人时光环仍提供最多 20 个百分点的中毒几率。',
          'Venom Golem 근처 적이 받는 추가 피해가 최대 7.5%에서 2%로 줄었습니다. 해당 적을 명중할 때 독 확률은 여전히 최대 20%p 증가합니다.',
        ),
      ],
    ],
    [
      'Guardians and minions|Стражи и приспешники|守护者与召唤物|수호자와 소환수',
      [
        localized(
          'Telegraphed boss blows deal about 25–30% less damage from Rupture Level 150 to Riven Tier 100, with a smaller reduction from Rupture Level 121.',
          'Предупреждённые атаки боссов наносят примерно на 25–30% меньше урона от Rupture Level 150 до Riven Tier 100. Меньшее снижение начинается с Rupture Level 121.',
          '从 Rupture Level 150 到 Riven Tier 100，首领有预警的重击伤害约降低 25–30%；从 Rupture Level 121 起已有小幅下降。',
          'Rupture Level 150부터 Riven Tier 100까지 예고된 우두머리 공격 피해가 약 25~30% 감소합니다. Rupture Level 121부터는 감소폭이 더 작습니다.',
        ),
        localized(
          'Summons start attacking sooner, including Grave Call’s first strike. More Dragonling passives show how often they helped.',
          'Приспешники быстрее вступают в бой, в том числе после Grave Call. Больше узлов Dragonling показывают частоту срабатывания.',
          '召唤物更快开始攻击，Grave Call 的首次攻击也不再停顿。更多 Dragonling 节点显示生效次数。',
          '소환수가 더 빨리 공격을 시작하며 Grave Call의 첫 공격도 지연되지 않습니다. 더 많은 Dragonling 노드에 기여 횟수가 표시됩니다.',
        ),
      ],
    ],
    [
      'Interface and fixes|Интерфейс и исправления|界面与修复|인터페이스 및 수정',
      [
        localized(
          'Gem, support, passive, item and keyword cards expand via Learn more after a short hover or with Alt. Ctrl-click allocates a passive without Apply. The hero-select camera hint disappears after rotating the hero.',
          'Короткие подсказки камней, саппортов, пассивок, предметов и терминов раскрываются при задержке курсора или по Alt. Ctrl + клик сразу берёт пассивку. Подсказка камеры пропадает после поворота героя.',
          '宝石、辅助、天赋、物品和关键词提示在稍停或按 Alt 后展开。Ctrl 点击可直接分配天赋。转动角色后，选人界面的镜头提示消失。',
          '젬·보조·패시브·아이템·키워드 카드는 잠시 가리키거나 Alt를 누르면 펼쳐집니다. Ctrl 클릭으로 패시브를 바로 찍을 수 있습니다. 영웅을 돌리면 선택 화면의 카메라 안내가 사라집니다.',
        ),
        localized(
          'Pathing goes around event stones, Slam effects no longer cover the screen on affected AMD cards, and arrows stay visible at speed and pick up added-element colours.',
          'Персонаж обходит камни событий. Slam больше не заслоняет экран осколками на затронутых AMD-картах. Быстрые стрелы видны и окрашиваются добавленной стихией.',
          '寻路会绕过事件石碑，受影响的 AMD 显卡不再被 Slam 碎石遮屏。高速箭矢保持可见并随附加元素变色。',
          '이벤트 돌을 돌아 이동하고, 문제가 있던 AMD 카드에서 Slam 파편이 화면을 가리지 않습니다. 빠른 화살도 보이며 추가 원소에 따라 색이 바뀝니다.',
        ),
        localized(
          'The Guide lists Market unlock at Rupture Level 25. Loot-filter rule controls and the XP-bar level setting work. Held skills continue while opening inventory or stats.',
          'В Guide указан верный порог Market: Rupture Level 25. Кнопки правил лут-фильтра и отображение уровня на полосе XP работают. Открытие сумки или статов не прерывает удерживаемое умение.',
          '指南标明市场在 Rupture Level 25 解锁。掉落过滤规则按钮和经验条等级设置恢复正常；打开背包或属性不会中断按住的技能。',
          '가이드에 시장이 Rupture Level 25에서 열린다고 표시됩니다. 전리품 필터 규칙과 경험치 바의 레벨 설정이 작동합니다. 가방이나 능력치를 열어도 누르고 있는 스킬이 계속됩니다.',
        ),
        localized(
          'Learned Cube recipes are account-wide. Edda’s Forge makes the red selected in Collection and can remake its base for gold. Primal reds are named accordingly; three-defence tooltips work. New stashes include Runes and Jewels and Idols tabs.',
          'Рецепты Cube общие для аккаунта. Edda’s Forge создаёт выбранную в Collection красную вещь и может повторно создать базу за золото. У Primal reds появилась пометка; подсказки с тремя защитами работают. В новом сундуке есть вкладки Runes и Jewels and Idols.',
          '已学 Cube 配方账号共享。Edda’s Forge 制作收藏中选中的红装，可花金币重新制作底材。Primal 红装标明名称，三防御词条提示修复；新仓库含符文、珠宝与神像分页。',
          '배운 Cube 조합법은 계정 공유입니다. Edda’s Forge가 Collection에서 고른 붉은 아이템을 만들며, 골드로 베이스를 다시 만들 수 있습니다. Primal 이름 표시와 방어 유형 세 가지의 툴팁이 수정되고 새 보관함에 룬 및 보석·우상 탭이 생깁니다.',
        ),
        localized(
          'Pinnacle remembers the last difficulty fought. Dark Wager waves arrive every 2.5 seconds instead of four. At the trap limit, idle traps are replaced first. Two-handed requirements clarify which weapons count. A same-PC Mercenary links in one click.',
          'Pinnacle запоминает последнюю сыгранную сложность. Волны Dark Wager идут каждые 2,5 секунды вместо четырёх. На лимите ловушек сначала заменяются простаивающие. Уточнили требования к двуручному оружию; наёмник на том же ПК привязывается одним кликом.',
          'Pinnacle 记住上次战斗难度。Dark Wager 波次间隔从 4 秒缩短至 2.5 秒。陷阱达上限时优先替换闲置陷阱。双手武器条件更清楚，同一电脑上的佣兵可一键绑定。',
          'Pinnacle이 마지막 전투 난이도를 기억합니다. Dark Wager의 웨이브 간격은 4초에서 2.5초로 줄었습니다. 한도에서는 대기 중인 함정부터 교체합니다. 양손 무기 조건이 명확해지고 같은 PC의 용병은 한 번 클릭으로 연결합니다.',
        ),
      ],
    ],
  ],
  comparisons: [
    {
      term: 'Lightning Arrow',
      aspect: 'Gem level 20 damage|Урон на 20-м уровне камня|宝石等级 20 伤害|젬 20레벨 피해',
      before: '1×',
      after: '≈1.41×',
      kind: 'buff',
    },
    {
      term: 'Wheeling Axe',
      aspect: 'Damage in the patch notes|Урон по патчноуту|说明中的伤害|노트의 피해',
      before: '1×',
      after: '≈2.14×',
      kind: 'buff',
    },
    {
      term: 'Venom Golem',
      aspect: 'Damage of its own hits|Урон собственных попаданий|自身命中伤害|자체 명중 피해',
      before: '1×',
      after: '1.39×',
      kind: 'buff',
    },
    {
      term: 'Venom Golem',
      aspect:
        'Aura: damage enemies take|Аура: получаемый врагами урон|光环：敌人承受伤害|오라: 적이 받는 피해',
      before: '7.5%',
      after: '2%',
      kind: 'nerf',
    },
    {
      term: 'Thousand Feathers',
      aspect:
        'Dexterity Evasion penalty|Штраф к уклонению от ловкости|敏捷闪避惩罚|민첩 회피 불이익',
      before: '50%',
      after: '25%',
      kind: 'buff',
    },
    {
      term: 'Dark Wager',
      aspect: 'Time between waves|Время между волнами|波次间隔|웨이브 간격',
      before: '4 s',
      after: '2.5 s',
      kind: 'change',
    },
  ],
  fileComparison: {
    from: 'Build 108',
    to: 'Build 109',
    note: 'Selected public archive fields, not a DPS measurement.|Выбранные поля публичных архивов, не замер DPS.|公开存档的部分字段，不是 DPS 实测。|공개 아카이브의 일부 필드이며 DPS 실측값이 아닙니다.',
    rows: [
      {
        term: 'Lightning Arrow',
        aspect: 'Late damage coefficient|Поздний коэффициент урона|后期伤害系数|후반 피해 계수',
        before: '12.8',
        after: '18',
        kind: 'buff',
      },
      {
        term: 'Wheeling Axe',
        aspect: 'Late damage coefficient|Поздний коэффициент урона|后期伤害系数|후반 피해 계수',
        before: '12.663',
        after: '27.1',
        kind: 'buff',
      },
      {
        term: 'Thousand Feathers',
        aspect:
          'Dexterity Evasion penalty|Штраф к уклонению от ловкости|敏捷闪避惩罚|민첩 회피 불이익',
        before: '50%',
        after: '25%',
        kind: 'buff',
      },
    ],
  },
};
