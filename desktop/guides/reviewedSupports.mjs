import reviewed from './reviewedSupports113.json';
import reviewed115 from './reviewedSupports115.json';

// Explanations from the supplied notes and exact comparison archives. Tags and gem
// requirements cross-checked against the pinned 113 Builder import (77ece981).
const updated = new Map(reviewed.map((entry) => [entry.id, entry]));
const descriptions115 = new Map(reviewed115.map(({ id, name, desc }) => [id, { name, desc }]));
const source115 =
  'Patch 115 support reference|Справка по саппортам патча 115|补丁 115 辅助宝石参考|패치 115 보조 젬 참고';
const bundledLabel =
  'Patch 113 support reference|Справка по саппортам патча 113|补丁 113 辅助宝石参考|패치 113 보조 젬 참고';

// Exact b114 support table; its eligibility tags and requirements match the bundled card.
const orbitDescription114 =
  'Projectiles circle you for 1.5 s, then each flies at the nearest enemy. Spells gain +1 projectile. 40% less damage. One cast circles at a time, one more per +orbiting bonus. Recasting sends the oldest off. Repeat hits on one enemy from one cast deal 95% less damage (attacks 97% less). Not for Orbiting Hammers or Rime Orb.|Снаряды кружат вокруг вас 1,5 с, затем летят к ближайшему врагу. Заклинания получают +1 снаряд. На 40% меньше урона. Одновременно кружат снаряды одного применения, плюс ещё одного за каждый бонус к числу орбит. При повторном применении улетают самые старые снаряды. Повторные попадания по одному врагу от одного применения наносят на 95% меньше урона (атаки на 97% меньше). Не работает с Orbiting Hammers и Rime Orb.|投射物环绕你 1.5 秒，随后飞向最近的敌人。法术获得 +1 个投射物。伤害总降 40%。同一时间只有一次施放的投射物环绕，每个额外环绕加成可多容纳一次施放。再次施放会释放最早的一组投射物。同一次施放重复命中同一敌人时，伤害总降 95%（攻击总降 97%）。不适用于 Orbiting Hammers 或 Rime Orb。|투사체가 1.5초 동안 주위를 돌다가 가장 가까운 적에게 날아갑니다. 주문에 투사체가 1개 추가됩니다. 피해가 40% 감소합니다. 기본적으로 한 번 시전한 투사체만 돌며, 추가 공전 보너스마다 한 번의 시전분이 더 공전합니다. 다시 시전하면 가장 오래된 투사체가 날아갑니다. 한 번의 시전으로 같은 적을 반복해서 적중시키면 피해가 95% 감소합니다(공격은 97%). Orbiting Hammers와 Rime Orb에는 적용되지 않습니다.';
const orbitSource114 =
  'Patch 114 support reference|Справка по саппортам патча 114|补丁 114 辅助宝石参考|패치 114 보조 젬 참고';

export function wikiSupportEntries(entries, installedBuild) {
  if (Number.isSafeInteger(installedBuild)) {
    const source = `Installed game · Build ${installedBuild}|Установленная игра · сборка ${installedBuild}|已安装游戏 · 版本 ${installedBuild}|설치된 게임 · 빌드 ${installedBuild}`;
    return entries.map((entry) =>
      updated.has(entry.id) || descriptions115.has(entry.id) || entry.id === 'orbit'
        ? { ...entry, supportSourceLabel: source }
        : entry,
    );
  }
  const offline = (entry) => ({ ...entry, supportSourceLabel: bundledLabel });
  const seen = new Set(entries.map(({ id }) => id));
  return [
    ...entries.map((entry) => {
      const reviewedDescription = descriptions115.get(entry.id);
      if (reviewedDescription)
        return { ...entry, ...reviewedDescription, supportSourceLabel: source115 };
      if (entry.id === 'orbit')
        return { ...entry, desc: orbitDescription114, supportSourceLabel: orbitSource114 };
      return updated.has(entry.id) ? offline(updated.get(entry.id)) : entry;
    }),
    ...reviewed.filter(({ id }) => !seen.has(id)).map(offline),
  ];
}
