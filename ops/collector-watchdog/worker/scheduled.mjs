import { backupDecision } from '../decision.mjs';
import { githubClient } from './github.mjs';

export const claimInterval = 20 * 60_000;
const combine = (market, ladder) => [...market, ...ladder.filter(row => row.status !== 'completed')];
const parseLeagues = (value) => {
  const rows = typeof value === 'string' ? value.split(',').map(x => x.trim()) : [];
  if (!rows.length || rows.length > 8 || rows.some(s => !/^[a-z0-9]+-(sc|hc)-trade$/.test(s))) throw Error('watchdog-leagues');
  return rows;
};

export async function tick(env, lease, { now = Date.now, client = githubClient() } = {}) {
  const leagues = parseLeagues(env.MARKET_LEAGUES);
  const [revision, market, ladder, lastClaim] = await Promise.all([
    client.head(), client.runs('market.yml'), client.runs('ladder.yml'), lease.lastClaim(),
  ]);
  const states = await Promise.all(leagues.map(async league => ({league,state:await client.status(revision,league)})));
  const decision = backupDecision({now:now(),states,runs:combine(market,ladder),lastClaim});
  if (decision !== 'eligible') return decision;
  if (env.ENABLE_DISPATCH !== 'true') return 'would-dispatch';
  if (!await lease.claim(now())) return 'already-claimed';
  const token = await client.installationToken(env, now());
  // Recheck the shared publication jobs before making the one fixed write.
  const [recentMarket, recentLadder] = await Promise.all([
    client.runs('market.yml', token), client.runs('ladder.yml', token),
  ]);
  const recent = backupDecision({now:now(),states,runs:combine(recentMarket,recentLadder)});
  if (recent !== 'eligible') return recent;
  await client.dispatchMarket(token);
  return 'dispatched';
}
