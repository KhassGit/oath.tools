// Card-only supplement from the official b113 and b114 skills.json archives.
// SHA-256 b113: ca97c7376516aa07719eb070e0249bcf2ffafec21357b5bef3c2d94ffed780de
// SHA-256 b114: bb83c9b69cdeb887737570c51225a0ffb32e76e8903a233e40938ae65452ea37
// Do not change the already published 113 → 114 comparison.
const zombiePatch114 = {
  from: { build: 113, hotfix: null },
  to: { build: 114, hotfix: null },
  truncated: false,
  changes: [
    ['Minion.Count', 1, 2],
    ['Minion.DamageMult', 1.65, 2.6],
    ['Minion.AttackEvery', 1, 0.85],
  ].map(([field, before, after]) => ({
    table: 'skills',
    file: 'skills.json',
    id: 'summon_zombie',
    field,
    before,
    after,
  })),
};

const fieldLabels = {
  Description: 'Description|Описание|描述|설명',
  Effectiveness: 'Weapon damage multiplier|Множитель урона оружия|武器伤害倍率|무기 피해 배율',
  EffectivenessEarly:
    'Early-level damage scaling|Скейлинг урона на низких уровнях камня|低等级宝石伤害缩放|초반 젬 피해 스케일링',
  EffectivenessEarlyHold:
    'Early scaling starts after gem level|Ранний скейлинг начинается после уровня камня|早期缩放开始的宝石等级下限|초반 스케일링 시작 직전 젬 레벨',
  EffectivenessEarlyFull:
    'Early scaling reaches full value at gem level|Ранний скейлинг достигает максимума на уровне камня|早期缩放达到完整数值的宝石等级|초반 스케일링 최대치 도달 젬 레벨',
  EffectivenessLate:
    'Late-level damage coefficient|Поздний коэффициент урона|后期伤害系数|후반 피해 계수',
  EffectivenessLateFrom:
    'Late scaling starting gem level|Уровень камня, с которого начинается поздний скейлинг|后期缩放开始的宝石等级|후반 스케일링 시작 젬 레벨',
  EffectivenessLateAt:
    'Late scaling reaches full value at gem level|Поздний скейлинг достигает максимума на уровне камня|后期缩放达到完整数值的宝石等级|후반 스케일링 최대치 도달 젬 레벨',
  ManaCost: 'Mana cost|Расход маны|法力消耗|마나 소모량',
  Cooldown: 'Cooldown|Перезарядка|冷却时间|재사용 대기시간',
  CooldownLate:
    'Late-level cooldown|Перезарядка на высоких уровнях камня|高等级宝石冷却时间|후반 젬 재사용 대기시간',
  CooldownLateAt:
    'Gem level for late cooldown|Уровень камня для поздней перезарядки|达到后期冷却时间的宝石等级|후반 재사용 대기시간 적용 젬 레벨',
  MinCooldown: 'Minimum cooldown|Минимальная перезарядка|最短冷却时间|최소 재사용 대기시간',
  CastTime: 'Cast time|Время каста|施法时间|시전 시간',
  ActionSpeed: 'Action speed|Скорость действия|动作速度|행동 속도',
  SpellMin: 'Minimum spell damage|Минимальный урон заклинания|法术最低伤害|주문 최소 피해',
  SpellMax: 'Maximum spell damage|Максимальный урон заклинания|法术最高伤害|주문 최대 피해',
  SpellGrowth: 'Spell damage growth|Рост урона заклинания|法术伤害成长|주문 피해 성장',
  Chains: 'Chains|Цепи|连锁次数|연쇄 횟수',
  Pierce: 'Pierce|Пронзание|穿透次数|관통 횟수',
  Projectiles: 'Projectiles|Снаряды|投射物数量|투사체 수',
  'Minion.Count':
    'Base summons per cast|Базовое число призывов за применение|每次施法的基础召唤数量|시전당 기본 소환 수',
  'Minion.DamageMult':
    'Minion damage coefficient|Коэффициент урона прислужника|召唤物伤害系数|소환수 피해 계수',
  'Minion.AttackEvery':
    'Minion attack interval|Интервал атак прислужника|召唤物攻击间隔|소환수 공격 간격',
  ConvertShare: 'Damage conversion share|Доля конверсии урона|伤害转换比例|피해 전환 비율',
};

export function wikiPatchFieldLabel(row) {
  const stored = Object.hasOwn(fieldLabels, row.field) ? fieldLabels[row.field] : null;
  if (stored) return stored;
  return row.field.replace(/([a-z])([A-Z])/g, '$1 $2');
}

export function wikiPatchTarget(entry) {
  if (entry?.category === 'gems') {
    if (entry.group === 'active') return { table: 'skills', id: entry.id };
    if (entry.group === 'support') return { table: 'supports', id: entry.id };
  }
  if (entry?.category === 'passiveNodes' && entry.passiveNodeId)
    return { table: 'passives', id: entry.passiveNodeId };
  return null;
}

export function wikiCardPatchHistory(entry, snapshots) {
  const target = wikiPatchTarget(entry);
  if (!target) return [];
  const matches = [];
  const seen = new Set();
  for (const snapshot of snapshots.filter(Boolean)) {
    const key = JSON.stringify([
      snapshot.from.build,
      snapshot.from.hotfix,
      snapshot.to.build,
      snapshot.to.hotfix,
    ]);
    if (seen.has(key)) continue;
    seen.add(key);
    const changes = snapshot.changes.filter(
      (row) => row.table === target.table && row.id === target.id,
    );
    if (changes.length) matches.push({ ...snapshot, changes });
  }
  if (target.table === 'skills' && target.id === 'summon_zombie') {
    const index = matches.findIndex(
      ({ from, to }) =>
        from.build === 113 && from.hotfix == null && to.build === 114 && to.hotfix == null,
    );
    if (index < 0) matches.push(zombiePatch114);
    else {
      const match = matches[index];
      const fields = new Set(
        match.changes.filter(({ file }) => file === 'skills.json').map(({ field }) => field),
      );
      matches[index] = {
        ...match,
        changes: [
          ...match.changes,
          ...zombiePatch114.changes.filter(({ field }) => !fields.has(field)),
        ],
      };
    }
  }
  return matches.sort(
    (a, b) => b.to.build - a.to.build || (b.to.hotfix ?? -1) - (a.to.hotfix ?? -1),
  );
}

// The card may still be backed by local or bundled catalog data. Do not assign
// its whole card a patch based on one number, or silently overwrite the catalog.
export function earlierCardValue(entry, history) {
  const latest = history.flatMap((patch) =>
    patch.changes
      .filter((row) => row.file === 'skills.json' && row.field === 'Effectiveness')
      .map((row) => ({ ...row, build: patch.to.build })),
  )[0];
  return latest && typeof latest.after === 'number' && entry.stats?.Effectiveness === latest.before
    ? latest
    : null;
}
