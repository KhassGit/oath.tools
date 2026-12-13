import reviewed from './reviewedSupports113.json';

// Explanations from the supplied notes and exact comparison archives. Tags and gem
// requirements cross-checked against the pinned 113 Builder import (77ece981).
const updated = new Map(reviewed.map((entry) => [entry.id, entry]));
const bundledLabel =
  'Patch 113 support reference|Справка по саппортам патча 113|补丁 113 辅助宝石参考|패치 113 보조 젬 참고';

export function wikiSupportEntries(entries, installedBuild) {
  if (Number.isSafeInteger(installedBuild)) {
    const source = `Installed game · Build ${installedBuild}|Установленная игра · сборка ${installedBuild}|已安装游戏 · 版本 ${installedBuild}|설치된 게임 · 빌드 ${installedBuild}`;
    return entries.map((entry) =>
      updated.has(entry.id) ? { ...entry, supportSourceLabel: source } : entry,
    );
  }
  const offline = (entry) => ({ ...entry, supportSourceLabel: bundledLabel });
  const seen = new Set(entries.map(({ id }) => id));
  return [
    ...entries.map((entry) => (updated.has(entry.id) ? offline(updated.get(entry.id)) : entry)),
    ...reviewed.filter(({ id }) => !seen.has(id)).map(offline),
  ];
}
