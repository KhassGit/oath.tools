export function isArchivedLeague(league, now = Date.now()) {
  return Boolean(league.archived || Date.parse(league.end) <= now);
}

// A reset public feed may publish a newer timestamp with zero heroes.
export function useArchivedLadder(league, snapshot, live, now = Date.now()) {
  return Boolean(
    isArchivedLeague(league, now) && snapshot?.heroes?.length && !live?.heroes?.length,
  );
}

// These are the last published Wayback captures of the finished public seasons.
// Keep them Ladder-only: the game's rotating league feed still owns live defaults.
const savedSeasons = [
  ['2', '2026-12-10', '71e579b9af736a9a9f978b0702c0435b0c388a5a', '09:58:01.277'],
  ['1', '2026-12-04', 'be1ba80824874e5aa6c6056d4eaab51c90d31e32', '09:58:00.419'],
];

const am3End = '2026-12-31T13:00:00Z';
const am3Fallbacks = {
  'am3-sc-trade': {
    day: '2026-12-14',
    revision: 'e14f88a920105705a0710286c1209fffd1a05019',
    time: '2026-12-14T08:18:00.428Z',
  },
  'am3-hc-trade': {
    day: '2026-12-14',
    revision: 'e14f88a920105705a0710286c1209fffd1a05019',
    time: '2026-12-14T08:18:00.428Z',
  },
};

export function ladderLeagueChoices(options, now = Date.now()) {
  const saved = new Map(
    savedSeasons.flatMap(([version, day, revision, time]) =>
      ['sc', 'hc'].map((mode) => {
        const id = 'am' + version + '-' + mode + '-trade';
        return [
          id,
          {
            id,
            name: 'Alpha Online v' + version + ' · ' + mode.toUpperCase() + ' Trade',
            latestArchive: { day, revision, time: day + 'T' + time + 'Z' },
          },
        ];
      }),
    ),
  );
  for (const [id, latestArchive] of Object.entries(am3Fallbacks)) {
    const knownEnd = Date.parse(options.find((league) => league.id === id)?.end);
    if (now < Math.max(Date.parse(am3End), Number.isFinite(knownEnd) ? knownEnd : 0)) continue;
    saved.set(id, {
      id,
      name: 'Alpha Online v3 · ' + (id.includes('-hc-') ? 'HC' : 'SC') + ' Trade',
      archived: true,
      rollingArchive: true,
      latestArchive,
    });
  }
  return [
    ...options.filter((league) => !league.private && !saved.has(league.id)),
    ...saved.values(),
  ];
}

export function ladderSnapshotChoice(league, history, revision, archiveDefault) {
  return revision
    ? history.find((entry) => entry.revision === revision)
    : archiveDefault || league?.latestArchive;
}

// AM3 discovery uses an actual pre-close capture as a fallback, not as the
// final result. Prefer a newer closed date only if its exact object opens.
export async function readRollingLadderArchive(
  league,
  history,
  readRankings,
  { perReadMs = 6000, budgetMs = 12000 } = {},
) {
  const fallback = league.latestArchive;
  const newer = history
    .filter((row) => Date.parse(row.time) > Date.parse(fallback.time))
    .slice(0, 2);
  const deadline = performance.now() + budgetMs;
  for (const candidate of newer) {
    const remaining = Math.ceil(deadline - performance.now());
    if (remaining <= 0) break;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.min(remaining, perReadMs));
    try {
      const rankings = await readRankings(league, candidate, controller.signal);
      if (!controller.signal.aborted && rankings.heroes.length)
        return { snapshot: candidate, rankings };
    } catch {
      // Only a failed candidate opens the next exact closed snapshot.
    } finally {
      clearTimeout(timer);
    }
  }
  return { snapshot: fallback, rankings: await readRankings(league, fallback) };
}
