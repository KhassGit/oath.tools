// Evidence: Patch 102 in-game Guide; Rifts/biomes.json, variants[fire_gnome].SubThemes.
export const patchTermGuides = [
  {
    id: 'weapon-damage-effectiveness',
    category: 'codex',
    group: 'glossary',
    title: 'Weapon damage multiplier|Множитель урона оружия|武器伤害倍率|무기 피해 배율',
    aliases: ['Effectiveness', 'Эффективность'],
    keys: 'weapon damage skill coefficient множитель урона оружия коэффициент Blade Vortex Patch 104',
    imageSrc: './mechanics/world.webp',
    headings: [
      'What it means|Что это значит|含义|의미',
      'Example: Blade Vortex|Пример: Blade Vortex|示例：Blade Vortex|예시: Blade Vortex',
    ],
    paragraphs: [
      'Effectiveness is the skill coefficient applied to its weapon damage component. A value of 1 means 100% of that component, not 100% more damage. It is not the final damage of a hit or the damage per second.|Effectiveness показывает, какую долю урона оружия берёт навык. 1 = 100% этой составляющей, а не +100% урона. Это не итоговый урон удара и не DPS.|Effectiveness 是技能对武器伤害部分使用的系数。1 表示该部分的 100%，不是额外增加 100% 伤害。它不是最终单次伤害或每秒伤害。|Effectiveness는 스킬의 무기 피해 부분에 적용되는 배율입니다. 1은 해당 부분의 100%이며 피해 100% 증가가 아닙니다. 최종 타격 피해나 초당 피해가 아닙니다.',
      'From Patch 103 to 104, the Blade Vortex table value rose from 2.3054× to 3.45×. That is about a 49.6% increase in this coefficient alone. It does not show the full gem-level curve or how much the build gained in combat.|С Patch 103 на 104 значение Blade Vortex в таблице выросло с 2,3054× до 3,45×. Это примерно +49,6% к самому коэффициенту, а не прирост DPS. По нему одному нельзя судить о росте урона по уровням камня или в бою.|从补丁 103 到 104，Blade Vortex 的表中系数从 2.3054 倍升至 3.45 倍；仅该系数提高约 49.6%。它不代表完整的宝石等级曲线或实战伤害增幅。|패치 103에서 104로 바뀌면서 Blade Vortex의 표 배율은 2.3054배에서 3.45배로 올랐습니다. 배율만 약 49.6% 증가한 것입니다. 젬 레벨별 변화나 실제 전투 피해 증가량은 이 값만으로 알 수 없습니다.',
    ],
  },
  {
    id: 'cogfall-yards',
    category: 'mechanics',
    group: 'ruptures',
    title: 'The Cogfall Yards|The Cogfall Yards|The Cogfall Yards|The Cogfall Yards',
    aliases: ['Cogfall Yards'],
    keys: 'Gnome Realms Robo Sigil Patch 102 Rupture Great Cog',
    imageSrc: './mechanics/gnomes.webp',
    headings: [
      'What it is|Что это|区域介绍|어떤 곳인가요',
      'What you can encounter|Кого можно встретить|可能遇到的敌人|등장하는 적',
      'Access and rewards|Вход и награды|进入与奖励|입장과 보상',
    ],
    paragraphs: [
      'An industrial scrapyard added to The Gnome Realms in Patch 102. It is a Rupture map variant, not a separate campaign zone. Look for cranes, rails and the fallen Great Cog.|Промышленная свалка в Gnome Realms, добавленная в Patch 102. Это вариант карты разлома, а не отдельная зона кампании. Ориентиры: краны, рельсы и упавшая большая шестерня Great Cog.|补丁 102 为侏儒王国新增的工业废料场，是裂隙地图变体，而非独立战役区域。地标有起重机、铁轨和倒下的 Great Cog。|패치 102에 Gnome Realms에 추가된 산업 폐기장입니다. 독립 캠페인 지역이 아닌 균열 지도 변형입니다. 크레인, 철로, 쓰러진 Great Cog가 특징입니다.',
      'The map table lists machine packs including steam wardens, rivet gunners, iron bruisers and mechanical golems. That describes the configured pool, not a guaranteed pack on every run.|В таблице карты указаны механические противники: паровые стражи, клепальщики, железные громилы и механические големы. Это список возможных групп, а не гарантия их появления в каждом заходе.|地图表列有蒸汽守卫、铆钉枪手、钢铁斗士和机械魔像。这是配置中的怪物池，不保证每场出现。|지도 데이터에는 증기 수호자, 리벳 사수, 철제 난투꾼, 기계 골렘이 포함됩니다. 설정상의 적 목록이며 매번 등장하는 것은 아닙니다.',
      'A Robo Sigil opens the parent Gnome Realms area. A Cogfall-specific unlock, spawn chance or unique drop was not verified. Do not treat region-wide loot as exclusive to this map.|Robo Sigil открывает родительский регион Gnome Realms. Отдельное условие доступа, шанс появления и эксклюзивный дроп Cogfall не подтверждены. Добыча всего региона не считается эксклюзивом этой карты.|Robo Sigil 可开启所属的侏儒王国。Cogfall 专属解锁、出现概率和独有掉落均未验证；区域掉落不等于本图独有。|Robo Sigil은 상위 지역 Gnome Realms를 엽니다. Cogfall 전용 해금, 등장 확률 또는 고유 드롭은 미확인입니다. 지역 전리품이 이 지도만의 전리품인 것은 아닙니다.',
    ],
    related: ['gnomes'],
  },
  {
    id: 'riven-atlas',
    category: 'mechanics',
    group: 'ruptures',
    title: 'Riven Atlas|Атлас Ривен|裂隙地图集|Riven Atlas',
    aliases: ['Riven Atlas unlock', 'открытие атласа'],
    keys: 'Patch 102 Hotfix 1 RL 79 Rupture Map',
    imageSrc: './mechanics/world.webp',
    headings: [
      'What it does|Зачем нужен|用途|용도',
      'How to open it|Как открыть|解锁方式|해금 방법',
    ],
    paragraphs: [
      'The Atlas is the passive tree for your Riven maps. Spend Atlas points through the Atlas button on a Riven map card; different branches support different farming goals.|Атлас — дерево пассивок для карт Ривен. Очки тратятся через кнопку Atlas на карточке карты; ветки рассчитаны на разные цели фарма.|地图集是 Riven 地图的被动树。在 Riven 地图卡片的地图集按钮中分配点数，不同分支适合不同刷图目标。|Atlas는 Riven 지도용 패시브 트리입니다. Riven 지도 카드의 Atlas 버튼에서 포인트를 쓰며, 가지마다 다른 파밍 목표에 도움이 됩니다.',
      'In Patch 102 Hotfix 1, clearing Rupture Level 79 unlocks the Atlas. If you already cleared it before the fix, reopen the Rupture Map.|В Patch 102 Hotfix 1 Атлас открывается после прохождения RL 79. Если закрыли его до исправления, снова откройте карту разломов.|补丁 102 热修复 1 中，通关裂隙 79 级解锁地图集。若修复前已通关，重新打开裂隙地图即可。|패치 102 핫픽스 1에서는 균열 79단계를 완료하면 Atlas가 열립니다. 수정 전에 완료했다면 균열 지도를 다시 여세요.',
    ],
    related: ['codex-c30_tw30c_atlas'],
  },
  {
    id: 'chase-reds',
    category: 'loot',
    group: 'sources',
    title: 'Chase reds|Редкие красные предметы|追逐红装|희귀 추적 레드',
    aliases: ['Chase red', 'source-exclusive Chase reds', 'редкие красные'],
    keys: 'unique loot source-exclusive drop Collection loot filter',
    paragraphs: [
      'Chase reds are a rare subset of red items. Use the Chase reds option in the loot filter to distinguish them from the broader Reds only filter.|Chase reds — редкая подгруппа красных предметов. Фильтр Chase reds выделяет именно её, а Reds only охватывает все красные предметы.|追逐红装是红装的稀有子类。拾取过滤器的 Chase reds 仅筛选此类装备，而 Reds only 涵盖全部红装。|Chase reds는 레드 아이템 중 희귀한 일부입니다. 전리품 필터에서 Chase reds로 이 종류만 표시할 수 있으며, Reds only는 모든 레드 아이템을 포함합니다.',
      'As of Patch 102 Hotfix 1, the Collection lists source-exclusive Chase reds and shows their drop source on each item card. This is a source reference, not a drop-rate estimate.|С Patch 102 Hotfix 1 в Коллекции есть Chase reds с единственным источником дропа: он указан на карточке. Это подсказка о месте дропа, а не оценка шанса.|从补丁 102 热修复 1 起，收藏会列出限定来源的追逐红装，并在物品卡上标出掉落来源。这不是掉率估算。|패치 102 핫픽스 1부터 컬렉션에 한정 출처 Chase reds가 나열되며 카드에 드롭 출처가 표시됩니다. 드롭 확률을 뜻하지는 않습니다.',
    ],
    related: ['codex-d1_collection_view', 'codex-c30_cpp_V3Ui69_QualTip'],
  }, // The public Dragonling table has two nodes with this name. This is the War Crown.
  {
    id: 'dragonling-paladin_a2_hammerbearer_war',
    category: 'codex',
    group: 'glossary',
    title:
      'Orbit of the Forge · War Crown|Orbit of the Forge · Боевая корона|Orbit of the Forge · 战冠|Orbit of the Forge · 전쟁 왕관',
    aliases: ['Orbit of the Forge'],
    keys: 'Dragonling Paladin Hammerbearer War Crown Orbit skills Patch 102',
    imageSrc: './mechanics/world.webp',
    headings: [
      'What it does|Что даёт|效果|효과',
      'Same name, different node|Одно имя, разные узлы|同名不同节点|이름이 같은 다른 노드',
    ],
    paragraphs: [
      'The Hammerbearer War Crown on the Paladin’s Dragonling costs 3 Ascension points. The Patch 102 game data lists 25% more damage for Orbit skills; the in-game patch notes record the increase from 15%.|Боевая корона Hammerbearer на дракончике паладина стоит 3 очка Вознесения. В данных Patch 102 у навыков Orbit 25% more урона; патчноут указывает, что раньше было 15%.|圣骑士幼龙 Hammerbearer 的战冠需要 3 点升华点。补丁 102 的游戏数据为环绕技能提供 25% 额外伤害；游戏内补丁说明记录了从 15% 上调。|성기사 드래곤링의 Hammerbearer 전쟁 왕관에는 승천 포인트 3점이 필요합니다. 패치 102 게임 데이터상 Orbit 스킬 피해가 25% 증폭되며, 게임 내 패치 노트에는 이전 값이 15%로 나옵니다.',
      'The Hammerbearer Capstone also called Orbit of the Forge is a separate node. It makes every sixth Orbit hit on the same enemy burst for Physical damage. The 15% → 25% change applies to the War Crown, not the Capstone.|У Hammerbearer есть одноимённый ключевой узел. Он вызывает всплеск физического урона при каждом шестом попадании Orbit по той же цели. Изменение с 15% до 25% относится к боевой короне, а не к этому узлу.|Hammerbearer 还有一个同名终极节点：对同一目标的每第六次环绕命中引发物理伤害爆发。15% 到 25% 的改动仅适用于战冠。|같은 이름의 Hammerbearer 최종 노드는 별개입니다. 같은 적에게 Orbit이 여섯 번째 적중할 때마다 물리 피해가 폭발합니다. 15%에서 25%로 바뀐 것은 전쟁 왕관입니다.',
    ],
    related: ['codex-c30_dragonling_passives'],
  },
];
