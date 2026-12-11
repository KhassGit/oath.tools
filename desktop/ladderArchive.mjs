import { requireMatchingLadderArchiveLeague, validateLadderSnapshot } from './ladderWayback.mjs';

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

export function ladderLeagueChoices(options) {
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
  return [
    ...options.filter((league) => !league.private && !saved.has(league.id)),
    ...saved.values(),
  ];
}

export function ladderSnapshotChoice(league, history, revision) {
  return revision ? history.find((entry) => entry.revision === revision) : league?.latestArchive;
}

export async function resolveSharedLadder(options, link, readRankings) {
  const league = options.find((entry) => entry.id === link.league);
  if (!league || (!link.snapshot && (league.latestArchive || isArchivedLeague(league))))
    throw Error('League unavailable');
  const capture = link.snapshot
    ? { revision: link.snapshot, time: link.time, day: link.time.slice(0, 10) }
    : null;
  const rankings = await readRankings(league, capture);
  if (capture) validateLadderSnapshot(rankings, capture);
  const found = rankings.heroes.find((row) => row.hero === link.hero);
  if (!found) throw Error('Hero unavailable');
  if (capture) {
    requireMatchingLadderArchiveLeague(rankings, found, league.id);
    if (!/^[a-f0-9]{64}$/.test(found.profile_archive ?? ''))
      throw Error('Exact profile unavailable');
  }
  return { league, capture, rankings, found };
}
