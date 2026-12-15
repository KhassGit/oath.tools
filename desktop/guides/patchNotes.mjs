import { patchFileComparisons } from './patchChangeExplorer.mjs';
import { patch103 } from './patch103.mjs';
import { patch104 } from './patch104.mjs';
import { patch106 } from './patch106.mjs';
import { patch107 } from './patch107.mjs';
import { patch108 } from './patch108.mjs';
import { patch109 } from './patch109.mjs';
import { patch110 } from './patch110.mjs';
import { patch111 } from './patch111.mjs';
import { patch112 } from './patch112.mjs';
import { patch113 } from './patch113.mjs';
import { patch114 } from './patch114.mjs';
import { patch115 } from './patch115.mjs';

// Editorial summary of the in-game Guide (Broken Oath, UI/patch_notes_en.txt).
// These are versioned historical notes, not a live game-version detector.
const release = (id, patch, hotfix, title, summary, sections, aliases = []) => ({
  id,
  patch,
  hotfix,
  category: 'patchNotes',
  group: 'gameUpdates',
  title,
  summary,
  sections,
  aliases,
  keys: [
    ...sections.flatMap(([, lines]) => lines),
    ...(patchFileComparisons[id]?.rows.map(({ term, before, after }) =>
      [term, before, after].join(' '),
    ) || []),
  ].join(' '),
  paragraphs: [summary],
  imageSrc: './currency/oathshard.png',
});

export const patchNotes = [
  {
    ...release('patch-115', 115, 0, patch115.title, patch115.summary, patch115.sections, [
      'Patch 115 notes',
      'Патчноут 115',
    ]),
    sourceLabel: patch115.source,
  },
  {
    ...release('patch-114', 114, 0, patch114.title, patch114.summary, patch114.sections, [
      'Patch 114 notes',
      'Патчноут 114',
    ]),
    sourceLabel: patch114.source,
  },
  {
    ...release('patch-113', 113, 0, patch113.title, patch113.summary, patch113.sections, [
      'Patch 113 notes',
      'Патчноут 113',
    ]),
    sourceLabel: patch113.source,
  },
  {
    ...release('patch-112', 112, 0, patch112.title, patch112.summary, patch112.sections, [
      'Patch 112 notes',
      'Патчноут 112',
    ]),
    sourceLabel: patch112.source,
  },
  {
    ...release('patch-111', 111, 0, patch111.title, patch111.summary, patch111.sections, [
      'Patch 111 notes',
      'Патчноут 111',
    ]),
    sourceLabel: patch111.source,
  },
  {
    ...release('patch-110', 110, 0, patch110.title, patch110.summary, patch110.sections, [
      'Patch 110 notes',
      'Патчноут 110',
    ]),
    sourceLabel: patch110.source,
    comparisons: patch110.comparisons,
  },
  {
    ...release('patch-109', 109, 0, patch109.title, patch109.summary, patch109.sections, [
      'Patch 109 notes',
      'Патчноут 109',
    ]),
    sourceLabel: patch109.source,
    comparisons: patch109.comparisons,
    fileComparison: patch109.fileComparison,
  },
  {
    ...release('patch-108', 108, 0, patch108.title, patch108.summary, patch108.sections, [
      'Patch 108 notes',
      'Патчноут 108',
    ]),
    sourceLabel: patch108.source,
    comparisons: patch108.comparisons,
    fileComparison: patch108.fileComparison,
  },
  {
    ...release('patch-107', 107, 0, patch107.title, patch107.summary, patch107.sections, [
      'Patch 107 notes',
      'Патчноут 107',
    ]),
    sourceLabel: patch107.source,
    comparisons: patch107.comparisons,
    fileComparison: patch107.fileComparison,
  },
  {
    ...release('patch-106', 106, 0, patch106.title, patch106.summary, patch106.sections, [
      'Patch 106 notes',
      'Патчноут 106',
    ]),
    sourceLabel: patch106.source,
    comparisons: patch106.comparisons,
    fileComparison: patch106.fileComparison,
  },
  {
    ...release('patch-104', 104, 0, patch104.title, patch104.summary, patch104.sections, [
      'Patch 104 notes',
      'Патчноут 104',
    ]),
    sourceLabel: patch104.source,
  },
  {
    ...release('patch-103', 103, 0, patch103.title, patch103.summary, patch103.sections, [
      'Patch 103 notes',
      'Патчноут 103',
    ]),
    sourceLabel: patch103.source,
  },
  release(
    'patch-102-hotfix-1',
    102,
    1,
    'Patch 102 · Hotfix 1|Patch 102 · Хотфикс 1|补丁 102 · 热修复 1|패치 102 · 핫픽스 1',
    'Follow-up to Patch 102: fixes the Atlas unlock and rebalances early Ruptures.|Хотфикс Patch 102: чинит открытие Атласа и меняет баланс ранних разломов.|修复地图集解锁并调整早期裂隙。|아틀라스 해금 오류를 수정하고 초반 균열을 조정했습니다.',
    [
      [
        'Buffs|Усиления|增强|상향',
        [
          'Power Shot and Split Shot hit up to 60% harder at low gem levels. The bonus tapers to zero at gem level 20.|Урон Power Shot и Split Shot на низких уровнях камня вырос до 60%. К 20-му уровню прибавка исчезает.|强力射击和分裂射击在低宝石等级最多提高 60% 伤害，20 级时不再加成。|Power Shot과 Split Shot의 낮은 젬 레벨 피해가 최대 60% 늘고, 20레벨에는 추가 피해가 없습니다.',
        ],
      ],
      [
        'Early Ruptures|Ранние разломы|早期裂隙|초반 균열',
        [
          'Guardian signature hits at RL 5–9 deal about 40% less damage. Gate 10 has half its previous life; regular packs at RL 5–10 gain life.|Фирменные удары Стражей на RL 5–9 наносят примерно на 40% меньше урона. Здоровье Врат 10 сократили вдвое, а обычным группам на RL 5–10 добавили здоровье.|RL 5–9 守护者的招牌攻击伤害降低约 40%。第 10 级关门生命减半，RL 5–10 普通怪群生命提高。|RL 5~9 수호자의 대표 공격 피해가 약 40% 감소했습니다. 10단계 관문의 생명력은 절반으로 줄고 RL 5~10 일반 무리는 더 튼튼해졌습니다.',
          'Sunscar Colossus has more than triple its previous life. Bosses now take damage immediately during phase moves.|У Sunscar Colossus больше чем втрое выросло здоровье. Во время фазовых приёмов боссы теперь получают урон сразу.|Sunscar Colossus 的生命超过原先三倍，首领在阶段动作中也会立即受到伤害。|Sunscar Colossus의 생명력이 세 배 이상 늘었고, 우두머리는 단계 전환 기술 중에도 즉시 피해를 받습니다.',
        ],
      ],
      [
        'Fixes|Исправления|修复|수정',
        [
          'Clearing RL 79 unlocks the Riven Atlas. If you already cleared it, reopen the Rupture Map.|Атлас открывается после прохождения RL 79. Если уровень уже пройден, достаточно снова открыть карту разломов.|通关 RL 79 解锁裂隙地图集；已通关的角色重新打开裂隙地图即可。|RL 79를 완료하면 Riven Atlas가 열립니다. 이미 완료했다면 균열 지도를 다시 여세요.',
          'Fixed missing online stash tabs, pre-reset heroes entering online, and life/mana/boss bars freezing at low graphics settings.|Починили пропавшие вкладки онлайн-сундука, вход старых героев в онлайн и зависание полосок здоровья и маны на низких настройках графики.|修复在线储物箱标签缺失、重置前角色误入在线模式，以及低画质下生命、法力和首领血条冻结。|온라인 보관함 탭 누락, 초기화 전 캐릭터의 온라인 진입, 낮은 그래픽 설정에서 상태 막대가 멈추는 문제를 수정했습니다.',
          'The Collection now lists source-exclusive Chase reds, with their drop source on the card.|В коллекции появились Chase reds с единственным источником дропа; источник указан на карточке.|收藏现在列出限定来源的追逐红装，卡片显示掉落来源。|컬렉션에 특정 출처에서만 나오는 Chase reds가 표시되며 카드에서 드롭 장소를 확인할 수 있습니다.',
        ],
      ],
    ],
  ),
  release(
    'patch',
    102,
    0,
    'Patch 102 · Online reset & balance|Patch 102 · Перезапуск онлайна и баланс|补丁 102 · 在线重置与平衡调整|패치 102 · 온라인 초기화 및 밸런스',
    'Broken Oath starts a fresh online league. Combat numbers shrink by roughly 50× overall, progression slows, and valuable drops are rarer. Balance percentages below are not raw DPS comparisons across leagues.|Broken Oath начинает новую онлайн-лигу. Масштаб боевых чисел уменьшился примерно в 50 раз, прогресс замедлился, ценный лут стал реже. Проценты ниже описывают баланс, а не сравнение абсолютного DPS между лигами.|Broken Oath 开启新的在线赛季。战斗数值整体缩小约 50 倍，进度放缓，贵重掉落更稀有。下列百分比不代表跨赛季的绝对 DPS。|Broken Oath의 새 온라인 리그가 시작됩니다. 전투 수치가 전반적으로 약 50분의 1이 되고 진행 속도와 귀중한 아이템 드롭률이 낮아졌습니다. 아래 수치는 리그 간 절대 DPS 비교가 아닙니다.',
    [
      [
        'Added|Добавили|新增|추가',
        [
          'The Cogfall Yards is a new area in the Gnome Realms. At the Summit (RT 100), Uber Pinnacles unlock; a first kill opens the eighth Sigil slot. Tempered Sigils can raise a map’s effective tier after the Summit.|В Gnome Realms добавили The Cogfall Yards. На Summit (RT 100) открываются Uber Pinnacles; первое убийство даёт восьмой слот сигила. После Summit закалённые сигилы могут повышать эффективный тир карты.|侏儒王国新增 The Cogfall Yards；在巅峰（RT 100）解锁超级巅峰首领，首杀解锁第八个印记槽。淬炼印记可在巅峰后提高地图阶级。|Gnome Realms에 The Cogfall Yards가 추가됐습니다. Summit(RT 100)에서 Uber Pinnacle이 열리며, 첫 처치로 여덟 번째 인장 슬롯을 해금합니다. Summit 이후 강화 인장은 지도의 실질 티어를 높일 수 있습니다.',
        ],
      ],
      [
        'Buffs|Усиления|增强|상향',
        [
          'At gem level 20, Chain Lightning gains about 30% damage and Frost Nova about 40%. Heart of the White Silence raises the Winter Orb limit bonus from +1 to +2.|На 20-м уровне камня Chain Lightning получил около +30% урона, Frost Nova около +40%. Бонус к лимиту Winter Orb на Heart of the White Silence вырос с +1 до +2.|20 级宝石时，连锁闪电伤害约 +30%，冰霜新星约 +40%。Heart of the White Silence 的 Winter Orb 上限加成从 +1 提高到 +2。|젬 20레벨 기준 Chain Lightning 피해가 약 30%, Frost Nova가 약 40% 늘었습니다. Heart of the White Silence의 Winter Orb 한도 보너스는 +1에서 +2가 됐습니다.',
          'Fuse Arrow gains about 45% damage at high gem levels; Ground Slam can hit up to twice as hard at levels 16–20, Earthshatter up to 20% harder, and high-level Gravereap 25% harder.|На высоких уровнях камня Fuse Arrow получил около +45% урона, Ground Slam на уровнях 16–20 до удвоения, Earthshatter до +20%, Gravereap +25%.|高等级 Fuse Arrow 伤害约 +45%，16–20 级 Ground Slam 最多翻倍，Earthshatter 最多 +20%，高等级 Gravereap +25%。|고레벨 Fuse Arrow 피해가 약 45%, 16~20레벨 Ground Slam은 최대 두 배, Earthshatter는 최대 20%, 고레벨 Gravereap은 25% 늘었습니다.',
          'Orbit of the Forge goes from 15% to 25% more Orbit skill damage. Oath of the Red Harvest goes from 20% to 30% more Bleeding damage.|У Orbit of the Forge множитель урона Orbit-навыков вырос с 15% до 25% more. У Oath of the Red Harvest урон кровотечения вырос с 20% до 30% more.|Orbit of the Forge 的环绕技能额外伤害从 15% 提高到 25%；Oath of the Red Harvest 的额外流血伤害从 20% 提高到 30%。|Orbit of the Forge의 Orbit 스킬 피해 증폭은 15%→25%, Oath of the Red Harvest의 출혈 피해 증폭은 20%→30%입니다.',
        ],
      ],
      [
        'Nerfs|Ослабления|削弱|하향',
        [
          'Wild Trog’s Thunderchord: Spark strike speed bonus 70–85% → 20–25%. Aegis Rebuke: now also deals 10% less damage.|Wild Trog’s Thunderchord: бонус к скорости ударов Spark 70–85% → 20–25%. Aegis Rebuke теперь даёт штраф 10% less к урону.|Wild Trog’s Thunderchord 的 Spark 攻击速度从 70–85% 降至 20–25%；Aegis Rebuke 新增 10% 总伤害惩罚。|Wild Trog’s Thunderchord의 Spark 타격 속도는 70~85%→20~25%, Aegis Rebuke에는 피해 10% 감폭이 추가됐습니다.',
          'Halo of the Restless Saint: Orbit bonus +2 → +1. Standing-still damage is disputed: 12–14% in the patch notes, 30–35% in the catalog. Actual in-game rolls are unconfirmed.|Halo of the Restless Saint: бонус Orbit +2 → +1. Урон стоя на месте: 12–14% в патчноуте, 30–35% в каталоге. Реальный игровой ролл не подтверждён.|Halo of the Restless Saint 的环绕数量从 +2 降至 +1。站立伤害：补丁说明 12–14%，目录 30–35%，实际词条范围未验证。|Halo of the Restless Saint의 Orbit 보너스는 +2→+1입니다. 정지 피해는 패치 노트 12~14%, 카탈로그 30~35%이며 실제 수치는 미확인입니다.',
          'Sentence of Rot: ailment damage taken bonus 45% → 30%. Venom Quiver: poison chance 50% → 25%. Wild Quiver: 20% → 10%.|Sentence of Rot: прибавка к получаемому урону от состояний 45% → 30%. Шанс отравления: Venom Quiver 50% → 25%, Wild Quiver 20% → 10%.|Sentence of Rot 的异常承伤加成从 45% 降至 30%；Venom Quiver 的中毒率 50%→25%，Wild Quiver 20%→10%。|Sentence of Rot의 상태 이상 받는 피해 보너스는 45%→30%, 중독 확률은 Venom Quiver 50%→25%, Wild Quiver 20%→10%입니다.',
          'Shatter deals half the previous damage and its burst no longer chains. Extra repeats from gear and the tree deal 75% of the original hit.|Shatter наносит половину прежнего урона, взрыв больше не идёт по цепочке. Дополнительные повторы от экипировки и дерева наносят 75% урона исходного попадания.|碎裂伤害减半且爆炸不再连锁。装备和天赋带来的额外重复攻击造成原命中伤害的 75%。|Shatter의 피해는 절반이고 폭발은 연쇄되지 않습니다. 장비 및 트리의 추가 반복은 원래 타격 피해의 75%를 줍니다.',
        ],
      ],
      [
        'Changed and removed|Изменили и убрали|调整与移除|변경 및 제거',
        [
          'Critical hits use a separate multiplier again, starting at 150%. Poison chance above 100% can apply more than one Poison per hit; trap skills share a single limit.|Криты снова используют отдельный множитель с базой 150%. Шанс отравления выше 100% может наложить несколько ядов за удар; у ловушек теперь общий лимит.|暴击再次使用独立倍率，基础为 150%。中毒率超过 100% 可单次施加多层中毒；陷阱技能共享数量上限。|치명타는 기본 150%의 별도 배율을 다시 사용합니다. 중독 확률이 100%를 넘으면 한 번에 여러 중독을 부여할 수 있고 덫은 한도를 공유합니다.',
          'A fast Guardian kill opens 2 RL ahead instead of 4. Riven Tiers no longer grant XP, and catch-up XP was removed.|Быстрое убийство Стража открывает 2 RL вперёд вместо 4. Riven Tiers больше не дают XP, ускоренное наверстывание опыта убрали.|快速击杀守护者从解锁前方 4 个 RL 改为 2 个。Riven Tier 不再给经验，追赶经验已移除。|수호자를 빠르게 처치하면 4단계 대신 2단계 앞까지 열립니다. Riven Tier의 경험치와 따라잡기 경험치가 제거됐습니다.',
        ],
      ],
      [
        'Loot|Добыча|掉落|전리품',
        [
          'Reds, magic idols, Gloomsilver and Oathcinder are rarer. From RL 150, most rare gear drops convert to gold. The Oath Unspoken drops only from Riven Lords.|Красные предметы, магические идолы, Gloomsilver и Oathcinder стали реже. С RL 150 большинство редких предметов превращается в золото при дропе. The Oath Unspoken выпадает только с Riven Lords.|红装、魔法神像、Gloomsilver 和 Oathcinder 更稀有。RL 150 起大多数稀有装备掉落会转化为金币。The Oath Unspoken 仅由 Riven Lord 掉落。|붉은 아이템, 마법 우상, Gloomsilver, Oathcinder 드롭이 줄었습니다. RL 150부터 대부분의 희귀 장비는 금화가 되며 The Oath Unspoken은 Riven Lord에게서만 나옵니다.',
        ],
      ],
      [
        'Fixes and UI|Исправления и интерфейс|修复与界面|수정 및 UI',
        [
          'The Rupture Map selects the map you click. Both the ladder and Rupture Map show hero levels again; the XP bar is easier to read.|На карте разломов выбирается именно та карта, по которой кликнули. В ладдере и на карте снова показываются уровни героев, полоска XP заметнее.|裂隙地图会选中点到的地图。排行榜和裂隙地图恢复显示角色等级，经验条更清晰。|균열 지도에서 클릭한 지도가 선택되고 래더와 균열 지도에 캐릭터 레벨이 다시 표시됩니다. 경험치 막대도 더 읽기 쉬워졌습니다.',
        ],
      ],
    ],
    ['Game patch', 'Патч игры'],
  ),
];

export function sortPatchHistory(entries) {
  return [...entries].sort((a, b) => b.patch - a.patch || b.hotfix - a.hotfix);
}

export const latestPatchNoteId = sortPatchHistory(patchNotes)[0]?.id || '';

export function patchNoteFor(entry) {
  if (!entry || !['patchNotes', 'codex'].includes(entry.category)) return;
  return patchNotes.find(
    (note) => note.id === entry.id && (entry.category === 'patchNotes' || entry.id === 'patch'),
  );
}
