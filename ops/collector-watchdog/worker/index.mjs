import { DurableObject } from 'cloudflare:workers';
import { claimInterval, tick } from './scheduled.mjs';
import { githubClient } from './github.mjs';
import { ladderTick } from './ladder.mjs';

export class MarketLease extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS claim (id INTEGER PRIMARY KEY CHECK(id=1), stamp INTEGER NOT NULL)');
  }
  lastClaim() {
    return this.ctx.storage.sql.exec('SELECT stamp FROM claim WHERE id = 1').toArray()[0]?.stamp ?? null;
  }
  claim(now) {
    if (!Number.isSafeInteger(now)) throw Error('claim-clock');
    return this.ctx.storage.transactionSync(() => {
      const previous = this.lastClaim();
      if (previous !== null && now - previous < claimInterval) return false;
      this.ctx.storage.sql.exec('INSERT INTO claim (id, stamp) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET stamp=excluded.stamp', now);
      return true;
    });
  }
  claimSlot(slot) {
    if (!Number.isSafeInteger(slot)) throw Error('claim-slot');
    return this.ctx.storage.transactionSync(() => {
      const previous = this.lastClaim();
      if (previous !== null && previous >= slot) return false;
      this.ctx.storage.sql.exec('INSERT INTO claim (id, stamp) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET stamp=excluded.stamp', slot);
      return true;
    });
  }

}

export default {
  async scheduled(_event, env) {
    let marketDispatched = false;
    try {
      const lease = env.MARKET_LEASE.getByName('market-history');
      const status = await tick(env, lease);
      console.log('market-watchdog', status);
      marketDispatched = status === 'dispatched';
    } catch (error) {
      // Preserve the lease on a failed or uncertain dispatch. Do not log
      // request bodies, response bodies, signatures or installation tokens.
      const message = error?.message;
      console.log('market-watchdog', /^github-http-\d{3}$/.test(message) ? message : 'unknown');
    }
    if (marketDispatched || !['observe', 'dispatch'].includes(env.LADDER_RESERVE_MODE)) return;
    try {
      const ladderLease = env.MARKET_LEASE.getByName('ladder-history-hourly-v1');
      console.log('ladder-watchdog', await ladderTick(env, ladderLease, githubClient()));
    } catch (error) {
      const message = error?.message;
      console.log('ladder-watchdog', /^(?:github-http|ladder-source)-\d{3}$/.test(message) ? message : 'unknown');
    }

  },
};
