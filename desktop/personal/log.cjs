const fs = require('node:fs/promises');
const { createHash } = require('node:crypto');

const { newMap, recordMap, riftGrant } = require('./mapFarm.cjs');
const { recordRewardFormat } = require('./rewardAudit.cjs');
const { recordVisit } = require('./riftVisits.cjs');
function logTime(line) {
  const match = /^\[(\d{4})\.(\d{2})\.(\d{2})-(\d{2})\.(\d{2})\.(\d{2}):(\d{3})\]/.exec(line);
  return match
    ? Date.UTC(+match[1], +match[2] - 1, +match[3], +match[4], +match[5], +match[6], +match[7])
    : null;
}
function record(session, line, historyOnly = false) {
  const match =
    /^\[([\d.]+)-[\d.:]+\].*?LogBrokenOath: Display: Pouch\d+: ([a-z0-9_]+) (\d+) -> (\d+) \(([+-]\d+)\)/.exec(
      line,
    );
  if (!match) return;
  const delta = Number(match[5]);
  if (
    Number(match[4]) - Number(match[3]) !== delta ||
    !delta ||
    ['constructor', 'prototype', '__proto__'].includes(match[2])
  )
    return;
  const at = logTime(line);
  if (at !== null && delta > 0) {
    const bucket = ((session.minutes ||= {})[Math.floor(at / 60000)] ||= {});
    bucket[match[2]] = (bucket[match[2]] || 0) + delta;
  }
  if (historyOnly) return;
  const entry = (session.coins[match[2]] ||= { gain: 0, spent: 0 });
  if (delta > 0) entry.gain += delta;
  else entry.spent -= delta;
  session.date = match[1].replaceAll('.', '-');
}
function recordLiveMap(farm, line, time) {
  recordMap(farm, line, time);
  recordRewardFormat(farm, line, time, riftGrant);
}
async function ingest(file, state, segment) {
  const fh = await fs.open(file, 'r');
  try {
    let { size } = await fh.stat();
    if (size < 512) return false;
    const prefix = Buffer.alloc(512);
    await fh.read(prefix, 0, 512, 0);
    const id = createHash('sha256').update(prefix).digest('hex');
    const start = segment?.from[id] || 0;
    if (segment?.to) size = Math.min(size, segment.to[id] || 0);
    if (size <= start) return false;
    const key = segment ? id + '-' + segment.index : id;
    const session = (state.sessions[key] ||= {
      offset: start,
      timelineOffset: start,
      itemOffset: start,
      date: '',
      coins: {},
    });
    if (session.farmVersion !== 4 && size >= (session.mapOffset || 0)) {
      session.farmVersion = 4;
      session.mapOffset = start;
      session.farm = newMap();
      if (session.hudFarm) {
        const { start } = session.hudFarm;
        session.hudFarm = { ...newMap(), start, end: start };
      }
    }
    // Rebuild time buckets from retained logs without crediting old balances twice.
    const timeline = Math.max(start, session.timelineOffset ?? start),
      map = Math.max(start, session.mapOffset ?? start);
    if (session.itemVersion !== 2 && size >= (session.itemOffset || 0)) {
      session.itemVersion = 2;
      session.itemOffset = start;
      delete session.itemReplay;
      for (const farm of [session.farm, session.hudFarm].filter(Boolean)) delete farm.itemMinutes;
    }
    if (session.visitVersion !== 18) {
      session.visitVersion = 18;
      delete session.pendingLevels;
      session.visitOffset = start;
      delete session.visits;
      delete session.clearReports;
      delete session.pendingGuest;
      delete session.nextVisit;
      delete session.visitFarm;
      delete session.inCapital;
      delete session.lastAtlas;
      delete session.lootEvents;
      delete session.visit;
      delete session.exit;
    }
    const visit = Math.max(start, session.visitOffset ?? start);
    const itemOffset = Math.max(start, session.itemOffset ?? start);
    const cursor = Math.min(itemOffset, visit, timeline, map, session.offset);
    const limit = Math.min(
      size,
      ...[itemOffset, visit, timeline, map, session.offset].filter((x) => x > cursor),
    );
    const historyOnly = cursor < session.offset;
    if (limit <= cursor) return false;
    const buffer = Buffer.alloc(Math.min(limit - cursor, 1024 * 1024));
    const { bytesRead } = await fh.read(buffer, 0, buffer.length, cursor);
    const end = buffer.subarray(0, bytesRead).lastIndexOf(10) + 1;
    if (!end) return false;
    const lines = buffer.toString('utf8', 0, end).split('\n');
    // Replaying older pickup or visit records must preserve the latest character and league.
    for (const line of historyOnly ? [] : lines) {
      const binding = /AtlasAcct\d+: .*? bound in league (\S+)/.exec(line);
      if (binding) session.gameLeague = binding[1];
      const own =
        /LogBrokenOath: Display: COOP: my hero ([^\r\n()]{1,48}) \((Mage|Paladin|Warrior|Samurai|Ranger|Necromancer)\) loaded, record packed/.exec(
          line,
        );
      if (own) session.hero = { name: own[1].trim(), role: own[2] };
      const saved =
        /LogBrokenOath: Display: Save: ([^\r\n]{1,48}) level \d+, \d+ items, \d+ passives, \d+ gold written/.exec(
          line,
        );
      if (saved && session.hero?.name !== saved[1].trim()) session.hero = { name: saved[1].trim() };
      const charFile = /SaveWrite\d+: ([a-z0-9_]+)\/BO_Char_[a-f0-9]{32} \d+ bytes written/i.exec(
        line,
      );
      if (charFile) session.characterFolder = charFile[1];
      const stash = /SaveWrite\d+: ([a-z0-9_]+\/BO_Stash_[a-z0-9_-]+) \d+ bytes written/i.exec(
        line,
      );
      if (stash) session.stashFile = stash[1];
    }
    const first = lines.find((line) => logTime(line) !== null);
    const last = lines.findLast((line) => logTime(line) !== null);
    if (first) session.start = Math.min(session.start ?? Infinity, logTime(first));
    if (last) session.end = Math.max(session.end ?? 0, logTime(last));
    if (cursor === visit) {
      for (const line of lines) recordVisit(session, line, logTime, segment?.bindingRange);
      session.visitOffset = cursor + end;
    }
    if (cursor === timeline) {
      for (const line of lines) record(session, line, historyOnly);
      session.timelineOffset = cursor + end;
    }
    if (cursor === itemOffset) {
      // Rebuild only item buckets on upgrade, preserving verified wallet adjustments.
      if (cursor < map) {
        const replay = (session.itemReplay ||= newMap());
        const replayLines = (chunk, afterReset) => {
          for (const line of chunk.split('\n')) {
            if (
              !/Capital: stage up|Capital: the wagon stands|No fighting in the Elven Capital|Rift: entering |zone_enter|Zone: SetZone|zone_exit Rift reason|Dragonling grabs rune_|Pinnacle\d+: \+|Reveal\d+: picked up|Display: (Sigil|Core): \+/.test(
                line,
              )
            )
              continue;
            recordMap(replay, line, logTime);
            if (!replay.itemMinutes) continue;
            for (const farm of [session.farm, afterReset && session.hudFarm].filter(Boolean)) {
              for (const [minute, counts] of Object.entries(replay.itemMinutes)) {
                const bucket = ((farm.itemMinutes ||= {})[minute] ||= {});
                for (const [id, n] of Object.entries(counts)) bucket[id] = (bucket[id] || 0) + n;
              }
            }
            delete replay.itemMinutes;
          }
        };
        const split = Math.max(0, Math.min(end, (session.hudStartOffset ?? Infinity) - cursor));
        replayLines(buffer.toString('utf8', 0, split), false);
        if (split < end) replayLines(buffer.toString('utf8', split, end), true);
      }
      session.itemOffset = cursor + end;
      if (session.itemOffset >= map) delete session.itemReplay;
    }
    if (cursor === map) {
      const farm = (session.farm ??= newMap());
      if (
        session.hudFarm &&
        cursor <= session.hudStartOffset &&
        session.hudStartOffset < cursor + end
      ) {
        for (const line of buffer.toString('utf8', 0, session.hudStartOffset - cursor).split('\n'))
          recordLiveMap(farm, line, logTime);
        session.hudFarm.inCapital = farm.inCapital;
        session.hudFarm.open = farm.open != null ? session.hudFarm.start : null;
        for (const line of buffer
          .toString('utf8', session.hudStartOffset - cursor, end)
          .split('\n'))
          recordLiveMap(farm, line, logTime);
      } else {
        for (const line of lines) recordLiveMap(farm, line, logTime);
      }
      if (session.hudFarm && cursor + end > session.hudStartOffset) {
        const afterReset = buffer.toString(
          'utf8',
          Math.max(0, session.hudStartOffset - cursor),
          end,
        );
        for (const line of afterReset.split('\n')) recordLiveMap(session.hudFarm, line, logTime);
      }
      session.mapOffset = cursor + end;
    }
    if (!historyOnly) session.offset = session.timelineOffset;
    return true;
  } finally {
    await fh.close();
  }
}
module.exports = { record, ingest };
