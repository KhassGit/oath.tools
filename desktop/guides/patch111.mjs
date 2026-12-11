const localized = (...texts) => texts.join('|');

export const patch111PinnacleLife = localized(
  'Pinnacle bosses now have 1.5 times the life of a Guardian of the same level. Adds, including Mirror Images, are capped at 3% of Guardian life, or 5% for Pinnacle bosses.',
  'У Pinnacle-боссов теперь в 1,5 раза больше здоровья, чем у стража того же уровня. У дополнительных врагов, включая Mirror Images, не больше 3% здоровья стража, а у прислужников Pinnacle-боссов предел 5%.',
  '在相同等级下，Pinnacle 首领生命为守护者的 1.5 倍。随从（包括 Mirror Images）生命上限为守护者生命的 3%，Pinnacle 首领的随从则为 5%。',
  'Pinnacle 보스의 생명력은 같은 레벨 Guardian의 1.5배입니다. Mirror Images를 포함한 추가 몬스터는 Guardian 생명력의 3%, Pinnacle 보스의 추가 몬스터는 5%가 상한입니다.',
);

export const patch111GateLastStand = localized(
  'Gate cards hide Last Stand where it cannot happen.',
  'Карточка Врат не показывает Last Stand там, где он невозможен.',
  '关门卡不再显示无法触发的 Last Stand。',
  'Gate 카드에서 발생할 수 없는 Last Stand는 숨깁니다.',
);

export const patch111 = {
  title:
    'Patch 111 · Online reset & Tormented Oathbreak|Patch 111 · Сброс онлайна и Tormented Oathbreak|补丁 111 · 在线重置与 Tormented Oathbreak|패치 111 · 온라인 초기화와 Tormented Oathbreak',
  summary: localized(
    'Online leagues start over. Clearing Riven Tier 100 unlocks Tormented Oathbreak, a one-life endgame with a weekly ruleset. Normal and magic packs have less life at high Riven tiers.',
    'Онлайн-лиги начинают с нуля. После зачистки Riven Tier 100 открывается Tormented Oathbreak: эндгейм с одной жизнью и еженедельными правилами. На высоких Riven Tier у обычных и магических групп меньше здоровья.',
    '在线赛季重新开始。通关 Riven Tier 100 后解锁 Tormented Oathbreak：只有一次生命，每周轮换规则。高阶 Riven 地图的普通和魔法怪群生命降低。',
    '온라인 리그가 새로 시작됩니다. Riven Tier 100을 완료하면 목숨이 하나뿐이고 규칙이 매주 바뀌는 Tormented Oathbreak가 열립니다. 높은 Riven Tier의 일반 및 마법 몬스터 무리의 생명력이 줄었습니다.',
  ),
  source: localized(
    'Summary of the supplied Patch 111 developer notes. The public 110 → 111 game-table comparison is separate; these are not combat measurements.',
    'Пересказ предоставленных заметок разработчика к патчу 111. Открытые таблицы 110 → 111 сравниваются отдельно. Это не замеры в бою.',
    '根据提供的开发者补丁 111 说明整理。公开的 110 → 111 游戏表格另行比较，未实测战斗伤害。',
    '제공된 개발자의 패치 111 노트를 요약했습니다. 공개 게임 데이터의 110 → 111 비교는 별도이며 전투 피해는 실측하지 않았습니다.',
  ),
  sections: [
    [
      'Online reset|Сброс онлайна|在线重置|온라인 초기화',
      [
        localized(
          'Online heroes, stashes, Market and ladders reset. Account, friends, Fellowship, cosmetics and existing offline heroes stay. Former online heroes move offline with their gear. Update the game to play online.',
          'Онлайн-герои, тайники, рынок и все рейтинги сброшены. Аккаунт, друзья, Fellowship, облики и прежние офлайн-герои сохраняются. Старые онлайн-герои переходят в офлайн вместе с экипировкой. Для онлайна нужно обновить игру.',
          '在线角色、仓库、市场和所有排行榜重置。账号、好友、Fellowship、外观和现有离线角色保留。旧在线角色连同装备转为离线角色。联机需要更新游戏。',
          '온라인 캐릭터, 보관함, 시장과 모든 순위표가 초기화됩니다. 계정, 친구, Fellowship, 외형과 기존 오프라인 캐릭터는 유지됩니다. 기존 온라인 캐릭터는 장비와 함께 오프라인으로 옮겨집니다. 온라인 플레이에는 업데이트가 필요합니다.',
        ),
      ],
    ],
    [
      'Tormented Oathbreak|Tormented Oathbreak|Tormented Oathbreak|Tormented Oathbreak',
      [
        localized(
          'After clearing Riven Tier 100, select Oathbreak on the Riven Atlas and insert a Tormented Oathbreak Core. Torment I is comparable to Riven Tier 100; difficulty rises through Torment XX. You can select one tier above your personal best. The area and rules are the same for everyone each week.',
          'После зачистки Riven Tier 100 выбери Oathbreak в Riven Atlas и вставь Tormented Oathbreak Core. Torment I сопоставим с Riven Tier 100, дальше сложность растёт до Torment XX. Можно выбрать ступень на одну выше личного рекорда. Зона и правила недели общие для всех.',
          '通关 Riven Tier 100 后，在 Riven Atlas 选择 Oathbreak 并放入 Tormented Oathbreak Core。Torment I 难度约等于 Riven Tier 100，逐级升至 Torment XX。可选择比个人最高通关高一级的难度。每周区域和规则对所有玩家相同。',
          'Riven Tier 100을 완료한 뒤 Riven Atlas에서 Oathbreak를 선택하고 Tormented Oathbreak Core를 넣으세요. Torment I은 Riven Tier 100에 해당하며 Torment XX까지 어려워집니다. 개인 최고 기록보다 한 단계 높은 난이도까지 선택할 수 있습니다. 매주 모든 플레이어에게 같은 지역과 규칙이 적용됩니다.',
        ),
        localized(
          'The ground cracks, the rifts pull in monsters from other lands, then a Riven Lord invades. Defeat it without dying to clear the run. The new TORMENT ladder column records your best Torment and clear time.',
          'Сначала земля трескается, затем разломы затягивают монстров из других земель, после чего вторгается Riven Lord. Победи его без смертей: лучший Torment и время зачистки попадут в колонку TORMENT.',
          '地面先开裂，裂口再从其他地区吸入怪物，最后 Riven Lord 入侵。无死亡击败它即可通关。榜单新增 TORMENT 列，记录最高通关等级和用时。',
          '지면이 갈라지고 균열이 다른 지역의 몬스터를 끌어들인 뒤 Riven Lord가 침입합니다. 죽지 않고 쓰러뜨리면 완료됩니다. 순위표의 새 TORMENT 열에 최고 단계와 완료 시간이 기록됩니다.',
        ),
        localized(
          'About one in eight Riven Tier maps has a cracked Oathstone near the start. Touch it to begin the event; monsters on ember cracks grow stronger as you go deeper. Kills keep the Oathfire lit; if it dies, the event ends. Five circles track gold, items, Sigils, crafting metals and a chance at a Core. Completed circles pay out even if you die.',
          'Примерно в одной из восьми карт Riven Tier у входа есть треснувший Oathstone. Коснись его, чтобы запустить событие. Монстры на огненных трещинах усиливаются по мере продвижения. Убийства поддерживают Oathfire; если огонь гаснет, событие заканчивается. Пять кругов дают золото, предметы, сигилы, металлы для крафта и шанс на Core. Награды за заполненные круги сохраняются даже после смерти.',
          '大约每八张 Riven Tier 地图就有一张在入口附近出现开裂的 Oathstone。触碰后开启事件；随着深入，火裂隙上的怪物变强。击杀可以维持 Oathfire，熄灭则事件结束。五个圆环对应金币、物品、Sigil、锻造金属和一次获得 Core 的机会；即使死亡，已填满的圆环也会发放奖励。',
          'Riven Tier 지도 약 여덟 장 중 한 장에서 시작 지점 근처에 금이 간 Oathstone이 나타납니다. 만지면 이벤트가 시작되고, 깊이 들어갈수록 불씨 균열 위의 몬스터가 강해집니다. 처치로 Oathfire를 유지하며 꺼지면 이벤트가 끝납니다. 다섯 원은 골드, 아이템, Sigil, 제작 금속과 Core 획득 기회를 나타냅니다. 사망해도 채운 원의 보상은 받습니다.',
        ),
      ],
    ],
    [
      'Difficulty|Сложность|难度|난이도',
      [
        localized(
          'Normal and magic Riven packs now have about two-thirds of their previous life at Tier 63, one-third at 80 and one-twelfth at 100. Rare monsters, Guardians, Lords and monster damage are unchanged.',
          'У обычных и магических групп Riven осталось примерно ⅔ прежнего здоровья на Tier 63, ⅓ на Tier 80 и 1/12 на Tier 100. Редкие монстры, стражи, лорды и урон врагов не изменились.',
          '普通和魔法 Riven 怪群的生命约为原来的三分之二（63 阶）、三分之一（80 阶）和十二分之一（100 阶）。稀有怪、守护者、领主及怪物伤害不变。',
          '일반 및 마법 Riven 무리의 생명력이 63단계에서는 이전의 약 3분의 2, 80단계에서는 3분의 1, 100단계에서는 12분의 1로 줄었습니다. 희귀 몬스터, Guardian, Lord와 몬스터 피해량은 그대로입니다.',
        ),
        patch111PinnacleLife,
      ],
    ],
    [
      'Buffs|Усиления|增强|상향',
      [
        localized(
          'Ranger: at high gem levels, Piercing Shot deals about 80% more damage and manually fired Split Shot about 30% more. Skyhunter on the Ranger Dragonling grants 8% more maximum Life.',
          'Ranger: на высоких уровнях камня Piercing Shot наносит примерно на 80% больше урона, а Split Shot при ручном выстреле примерно на 30%. Skyhunter в дереве Dragonling даёт на 8% больше максимального здоровья.',
          '游侠：在高宝石等级下，Piercing Shot 的伤害约提高 80%，手动施放的 Split Shot 约提高 30%。游侠 Dragonling 的 Skyhunter 额外提高 8% 最大生命。',
          'Ranger: 높은 젬 레벨에서 Piercing Shot 피해가 약 80%, 직접 발사한 Split Shot 피해가 약 30% 증가합니다. Ranger Dragonling의 Skyhunter는 최대 생명력 8% 증폭을 부여합니다.',
        ),
        localized(
          'Necromancer: Unholy Void deals about 80% more damage at high gem levels. Paladin: Dragonling Iron Saint grants +4% to maximum elemental resistances instead of +2%.',
          'Necromancer: Unholy Void на высоких уровнях камня наносит примерно на 80% больше урона. Paladin: Iron Saint в дереве Dragonling даёт +4% к максимуму стихийных сопротивлений вместо +2%.',
          '死灵法师：高宝石等级的 Unholy Void 伤害约提高 80%。圣骑士：Dragonling 的 Iron Saint 将最大元素抗性加成从 +2% 提高至 +4%。',
          'Necromancer: 높은 젬 레벨의 Unholy Void 피해가 약 80% 증가합니다. Paladin: Dragonling의 Iron Saint가 최대 원소 저항을 +2% 대신 +4% 올립니다.',
        ),
      ],
    ],
    [
      'Nerfs|Ослабления|削弱|하향',
      [
        localized(
          'Samurai: Shuriken Fan deals about 18% less damage at high gem levels.',
          'Samurai: Shuriken Fan на высоких уровнях камня наносит примерно на 18% меньше урона.',
          '武士：高宝石等级的 Shuriken Fan 伤害约降低 18%。',
          'Samurai: 높은 젬 레벨에서 Shuriken Fan 피해가 약 18% 감소합니다.',
        ),
      ],
    ],
    [
      'Combat and interface numbers|Урон и подсказки|战斗与数值显示|전투와 수치 표시',
      [
        localized(
          'Orbiting Hammers now hit targets right next to you and the Character sheet matches their behaviour. The Armour tooltip shows how much of a large hit it stops; the death screen shows actual damage after Last to Fall. The Energy Shield tooltip lists the contribution from Evasion.',
          'Orbiting Hammers теперь попадают по врагам вплотную, а лист персонажа показывает соответствующие цифры. Подсказка брони указывает, сколько урона она поглощает у сильного удара; экран смерти показывает фактический урон после Last to Fall. В подсказке Energy Shield виден вклад уклонения.',
          'Orbiting Hammers 现在能击中贴身目标，角色面板数值与实际表现相符。护甲提示显示可减免多少重击伤害；死亡界面显示经过 Last to Fall 后的实际伤害。能量护盾提示列出闪避的贡献。',
          'Orbiting Hammers가 바로 옆 적도 맞히며 캐릭터 창 수치가 실제 동작과 일치합니다. 방어도 툴팁은 강한 공격을 얼마나 막는지, 사망 창은 Last to Fall 적용 후 실제 받은 피해를 표시합니다. 에너지 보호막 툴팁에 회피 기여분이 표시됩니다.',
        ),
        localized(
          'Temper a Support Gem shows owned and required materials, highlights shortages, previews the gem before and after, and lists only skills that have it socketed.',
          'Кузница при закалке саппорта сравнивает имеющиеся и нужные материалы, подсвечивает нехватку, показывает камень до и после и перечисляет только умения, в которые он вставлен.',
          '辅助宝石淬炼会对照已有和所需材料、标出缺少的材料、预览淬炼前后，并且只列出已镶嵌该宝石的技能。',
          '보조 젬 단련 화면이 보유 및 필요 재료를 비교하고 부족한 재료를 표시합니다. 단련 전후를 미리 보여 주며, 해당 젬이 장착된 스킬만 나열합니다.',
        ),
        localized(
          'The Rupture Map shows the Guardian’s actual heavy-hit damage and danger rating. A flying Guardian’s landing ring stays visible for the full warning.',
          'Карта Rupture показывает реальный урон сильного удара стража и соответствующий уровень опасности. Кольцо приземления летающего стража видно весь период предупреждения.',
          'Rupture 地图卡显示守护者重击的实际伤害和危险程度。飞行守护者的落地圈在整个预警期间可见。',
          'Rupture 지도 카드가 Guardian의 실제 강타 피해와 위험도를 보여 줍니다. 비행 Guardian의 착지 원이 경고 내내 표시됩니다.',
        ),
        patch111GateLastStand,
      ],
    ],
    [
      'Fixes|Исправления|修复|수정',
      [
        localized(
          'Atlas node picks update the Rupture Map card immediately. The Sigil card sits beside its sockets, and loot labels no longer slip under the bottom HUD.',
          'Выбор узла Атласа сразу обновляет карточку Rupture Map. Карточка сигила теперь сбоку от гнёзд, а подписи лута не прячутся под нижней панелью.',
          '选择地图集节点后 Rupture 地图卡立即更新。Sigil 卡片移到插槽旁，地面战利品标签不再滑到下方 HUD 下面。',
          'Atlas 노드를 선택하면 Rupture 지도 카드가 즉시 갱신됩니다. Sigil 카드는 소켓 옆에 놓이고 전리품 이름표는 하단 HUD 아래로 밀려나지 않습니다.',
        ),
        localized(
          'The Mercenaries window explains linking rewards and its button can be hidden in Settings > Interface. Wear new finds no longer equips filtered-out items or salvages the inventory copy instead.',
          'Окно Mercenaries объясняет награду за привязку, а его кнопку можно скрыть в Settings > Interface. Автоэкипировка больше не надевает скрытые лут-фильтром предметы и не разбирает вместо них экземпляр из сумки.',
          'Mercenaries 窗口说明关联奖励，其按钮可在设置的界面选项中隐藏。自动穿戴不再装备战利品过滤器隐藏的物品，也不再误分解背包中的副本。',
          'Mercenaries 창이 연동 보상을 설명하며 설정의 인터페이스에서 버튼을 숨길 수 있습니다. 새 아이템 자동 장착은 필터로 숨긴 아이템을 착용하거나 가방 속 아이템을 대신 분해하지 않습니다.',
        ),
        localized(
          'Grukk the Quartermaster appears after every clear, including in parties. On the launcher, Play with a friend provides a shareable party code.',
          'Интендант Grukk появляется после каждой зачистки, в том числе в группе. Кнопка Play with a friend в лаунчере выдаёт код группы.',
          '军需官 Grukk 每次通关后都会出现，组队时也是如此。启动器的与好友同玩功能会生成可分享的队伍代码。',
          '병참장교 Grukk가 파티를 포함해 완료 후마다 등장합니다. 런처의 친구와 함께 플레이에서 공유할 파티 코드를 발급합니다.',
        ),
        localized(
          'The Market’s Post a want form fits any item on screen. Chat, Market rows and the skill picker no longer open with a large blank gap.',
          'Форма Post a want на рынке помещается на экране с любым предметом. В чате, списке рынка и выборе умений больше нет большого пустого зазора при открытии.',
          '市场的求购表单能在屏幕内显示任意物品。聊天、市场条目及技能选择器打开时不再出现大块空白。',
          '시장의 구매 요청 양식은 어떤 아이템이든 화면 안에 들어갑니다. 채팅, 시장 목록과 스킬 선택기를 열 때 큰 빈 공간이 생기지 않습니다.',
        ),
      ],
    ],
  ],
};
