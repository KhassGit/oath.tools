const { pinnaclePickup } = require('./pinnaclePickup.cjs');
const { newMap, recordMap, capitalLocation } = require('./mapFarm.cjs');
const BEGIN = /LogBrokenOath: Display: SigTel\d+: Rift start slotted /;
const EXIT = /LogBrokenOath: Telemetry: zone_exit (\w+) reason (\w+)/;
const CLOCK = /LogBrokenOath: Telemetry: zone_exit clock .* wall_s (\d+)/;
function recordVisit(session, line, time, requireStart = false) {
  const runLevels =
    /Display: (?:RivenTier\d+: enter RL (\d+) RT (-?\d+)\b|Online: run \S+ started \(RL (\d+), Riven Tier (-?\d+)\))/.exec(
      line,
    );
  if (runLevels) {
    const level = Number(runLevels[1] ?? runLevels[3]);
    const rivenTier = Number(runLevels[2] ?? runLevels[4]);
    session.pendingLevels = { level, rivenTier, at: time(line) };
    const visit = session.nextVisit || (!session.exit && session.visit);
    if (visit && (!visit.level || visit.level === level))
      Object.assign(visit, { level, rivenTier });
  }
  const guest = /Display: Duo\d+: friend run started with the host \(RL (\d+),/.exec(line);
  if (guest) session.pendingGuest = { at: time(line), level: Number(guest[1]) };
  if (capitalLocation(session, line)) {
    delete session.nextVisit;
    delete session.visit;
    delete session.visitFarm;
    delete session.exit;
    return;
  }
  if (session.visit && !session.exit && !line.includes('zone_exit ')) {
    if (line.includes('Clock92: guardian_fight')) {
      const match =
        /Display: Clock92: guardian_fight ([a-z0-9_]+) kill \| engaged ([\d.]+) s, first hit [\d.]+ s ago \| dealt (\d+) = (\d+) dps \(hero_dps \d+\)/.exec(
          line,
        );
      if (match) {
        const at = time(line);
        const fights = (session.visit.guardianFights ||= []);
        if (at != null && !fights.some((f) => f.at === at && f.boss === match[1]))
          fights.push({
            at,
            boss: match[1],
            seconds: Number(match[2]),
            damage: Number(match[3]),
            dps: Number(match[4]),
          });
      }
    }
    const piles =
      /Display: LootFlow\d+: L_Zone_Rift .*?gold piles (\d+)/.exec(line) ||
      /Telemetry: map_clear queued .*?"loot_gold_piles":(\d+)/.exec(line);
    if (piles && Number(piles[1]) > 0)
      session.visit.goldPiles = Math.max(session.visit.goldPiles || 0, Number(piles[1]));
    const goldDrop = /LogBrokenOath: Display: COOP: my drop 4 (\d+) from the host/.exec(line);
    if (goldDrop) {
      session.visit.goldDropped = (session.visit.goldDropped ?? 0) + Number(goldDrop[1]);
    }
    const farm = (session.visitFarm ||= { ...newMap(), open: session.visit.start });
    recordMap(farm, line, time);
  }
  const account = /AtlasAcct\d+: (.*?) bound in league (\S+)/.exec(line);
  if (account && session.atlasOwner !== account[1] + ':' + account[2]) {
    delete session.lastAtlas;
    session.atlasOwner = account[1] + ':' + account[2];
  }
  const atlas = /Display: RivenAtlas\d+: map RL \d+ RT -?\d+ nodes (.*?) ->/.exec(line);
  if (atlas) {
    session.lastAtlas = {
      nodes: atlas[1]
        .split(',')
        .map((s) => s.trim())
        .filter((s) => /^[a-z0-9_]+$/.test(s)),
      at: time(line),
    };
  }
  const enter = /LogBrokenOath: Display: TelLevel\d+: zone_enter (\w+)/.exec(line);
  const zone = /LogBrokenOath: Display: Zone: SetZone '(.+)' \(rift\):/.exec(line);
  const pick = /Display: MapPick\d+: (\w+) (\w+) RL (\d+) band (\d+) /.exec(line);
  if (pick)
    session.pendingMap = {
      kind: pick[1],
      sector: pick[2],
      level: Number(pick[3]),
      band: Number(pick[4]),
    };
  const entry = /Display: Rift: entering (.+?) \(([^,]+), [^,]+, RL (\d+) \/ ML \d+, seed /.exec(
    line,
  );
  if (entry) {
    session.nextVisit = {
      start: time(line),
      sigils: 0,
      core: 0,
      reveals: 0,
      zone: entry[1],
      level: Number(entry[3]),
      ...(entry[2].startsWith('core_') ? { coreVariant: entry[2] } : {}),
    };
    if (session.pendingMap?.level === session.nextVisit.level)
      Object.assign(session.nextVisit, session.pendingMap);
    delete session.pendingMap;
    return;
  }
  if (enter && enter[1] !== 'L_Zone_Rift') {
    delete session.nextVisit;
    delete session.pendingMap;
    delete session.pendingGuest;
    delete session.visit;
    delete session.visitFarm;
    delete session.exit;
    return;
  }
  if (session.nextVisit && (enter || zone || (BEGIN.test(line) && !session.visit))) {
    session.visit = { ...session.nextVisit, start: time(line) };
    delete session.nextVisit;
    delete session.visitFarm;
  }
  if (BEGIN.test(line) && session.nextVisit) {
    session.nextVisit.usedCount = Number(line.match(/Rift start slotted (\d+)/)[1]);
    return;
  }
  if (BEGIN.test(line) || enter || zone) {
    session.visit ??= { start: time(line), sigils: 0, core: 0, reveals: 0 };
    if (session.pendingGuest) {
      const elapsed = time(line) - session.pendingGuest.at;
      if (elapsed >= 0 && elapsed < 30000) {
        session.visit.guest = true;
        session.visit.level = session.pendingGuest.level;
        delete session.visit.atlasNodes;
        delete session.visit.atlasAt;
      }
      delete session.pendingGuest;
    }
    if (BEGIN.test(line))
      session.visit.usedCount = Number(line.match(/Rift start slotted (\d+)/)?.[1] ?? 0);
    if (
      !session.visit.guest &&
      session.lastAtlas &&
      !session.visit.atlasNodes &&
      session.lastAtlas.at <= session.visit.start
    ) {
      session.visit.atlasNodes = session.lastAtlas.nodes;
      session.visit.atlasAt = session.lastAtlas.at;
    }
    if (session.pendingLevels) {
      const { at, level, rivenTier } = session.pendingLevels;
      if (
        time(line) >= at &&
        time(line) - at < 30000 &&
        (!session.visit.level || session.visit.level === level)
      )
        Object.assign(session.visit, { level, rivenTier });
      delete session.pendingLevels;
    }
    if (zone) session.visit.zone = zone[1];
    delete session.exit;
    return;
  }
  if (line.includes('Telemetry: zone_exit ')) {
    const exit = EXIT.exec(line);
    if (exit) {
      delete session.pendingLevels;
      session.exit = exit[1] === 'Rift' ? { at: time(line), reason: exit[2] } : null;
      if (!session.exit) {
        delete session.visit;
        delete session.visitFarm;
      }
      return;
    }
    const clock = session.exit && CLOCK.exec(line);
    if (clock) {
      const { at, reason } = session.exit;
      const seconds = Number(clock[1]);
      if (
        at !== null &&
        time(line) >= at &&
        time(line) - at < 1000 &&
        Number.isSafeInteger(seconds) &&
        (!requireStart || session.visit)
      ) {
        const visits = (session.visits ||= []);
        if (visits.at(-1)?.at !== at) {
          if (session.visit && session.visitFarm) {
            if (session.visitFarm.goldPicked)
              session.visit.goldPicked = session.visitFarm.goldPicked;
            session.visit.coins = session.visitFarm.coins;
            const items = {};
            for (const bucket of Object.values(session.visitFarm.itemMinutes || {}))
              for (const [id, n] of Object.entries(bucket)) items[id] = (items[id] || 0) + n;
            session.visit.valuedItems = items;
          }
          visits.push({ at, reason, seconds, pickups: session.visit || null });
        }
      }
      delete session.exit;
      delete session.visit;
      delete session.visitFarm;
    }
    return;
  }
  if (session.visit && !session.exit) {
    const pick = /Loot: unique pick level \d+ -> ([a-z0-9_]+) /.exec(line);
    if (pick)
      session.visit.pendingRed = {
        id: pick[1],
        frame: line.match(/^\[[^\]]+\]\[(.*?)\]/)?.[1],
        at: time(line),
      };
    if (line.includes('Loot: an item (rarity ')) {
      const cand = session.visit.pendingRed;
      if (
        cand &&
        line.includes('Loot: an item (rarity 3)') &&
        cand.frame &&
        cand.frame === line.match(/^\[[^\]]+\]\[(.*?)\]/)?.[1] &&
        time(line) - cand.at >= 0 &&
        time(line) - cand.at < 100
      )
        (session.visit.redIds ||= []).push(cand.id);
      delete session.visit.pendingRed;
    }
  }
  if (line.includes('Telemetry: map_clear queued {')) {
    const reds = /"loot_reds":(\d+)[,}]/.exec(line);
    const mode = /"mode":"(\w+)"/.exec(line);
    const kind = /"kind":"(\w+)"/.exec(line);
    const at = time(line);
    if (reds && at != null) {
      (session.clearReports ||= []).push({
        at,
        pickups: {
          zone: session.visit?.zone,
          mode: mode?.[1],
          kind: kind?.[1],
          redDrops: Number(reds[1]),
          redIds:
            session.visit?.redIds?.length === Number(reds[1])
              ? session.visit.redIds.slice()
              : undefined,
        },
      });
    }
    if (!session.visit || session.exit) return;
    if (mode) session.visit.mode = mode[1];
    if (kind) session.visit.kind = kind[1];
    if (reds) session.visit.redDrops = Number(reds[1]);
  }
  const sigil = /LogBrokenOath: Display: Sigil: \+(\d+) (Sigil .*?), pouch \d+/.exec(line);
  const sigilKey = sigil?.[2].match(/\(([a-z0-9_.]+)\)$/i)?.[1];
  const core = /LogBrokenOath: Display: Core: \+(\d+) Core Sigil \(drop\)/.exec(line);
  const reveal = /LogBrokenOath: Display: Reveal\d+: picked up (\w+) Roll \d+%/.exec(line);
  const fragment = session.visit && line.includes('Pinnacle') && pinnaclePickup(line);
  if (sigil || core || reveal || fragment) {
    const at = time(line);
    if (at != null)
      (session.lootEvents ||= []).push({
        start: session.visit?.start,
        sigilKey,
        at,
        zone: session.visit?.zone,
        mode: session.visit?.mode,
        kind: session.visit?.kind,
        type: sigil ? 'sigil' : core ? 'core' : 'item',
        id: sigil
          ? sigil[2].split(' (')[0].trim()
          : core
            ? 'Core Sigil'
            : fragment?.id || reveal[1],
        n: fragment?.amount ?? (reveal ? 1 : Number((sigil || core)[1])),
      });
  }
  const loadout = session.nextVisit || session.visit;
  if (loadout) {
    const sigilEffects = /Display: Sigil: the run's juice \((\d+) sigils?\): (.+)/.exec(line);
    if (sigilEffects) {
      loadout.sigilEffects = sigilEffects[2].trim();
      loadout.usedCount ??= Number(sigilEffects[1]);
    }
    const equipped = /Display: Sigil: (\d+) slotted into \S+ \(([^)]*)\)/.exec(line);
    if (equipped) {
      const ids = equipped[2].trim().split(/\s+/).filter(Boolean);
      if (ids.length === +equipped[1]) loadout.usedSigils = ids;
    }
    const pressure =
      /Display: CorePress\d+: entered at pressure (\d+) \(top \d+, Core-touched x([\d.]+), reds x([\d.]+)\)/.exec(
        line,
      );
    if (pressure)
      loadout.corePressure = {
        pressure: Number(pressure[1]),
        touched: Number(pressure[2]),
        reds: Number(pressure[3]),
      };
    const qty = /CoreQty\d+: in the run, Item Quantity ([+-]?[\d.]+)%/.exec(line);
    if (qty) loadout.quantity = Number(qty[1]);
  }
  if (!session.visit || session.exit) return;
  if (/LogBrokenOath: Display: WorldEvent: obelisk wave \d+\/\d+/.test(line))
    session.visit.obelisk = true;
  if (sigil) {
    const count = Number(sigil[1]);
    session.visit.sigils += count;
    const name = sigil[2].split(' (')[0].trim();
    const counts = (session.visit.sigilNames ||= {});
    counts[name] = (counts[name] || 0) + count;
    if (sigilKey) {
      const variants = (session.visit.sigilVariants ||= {});
      variants[sigilKey] = (variants[sigilKey] || 0) + count;
    }
  }
  if (core) session.visit.core += Number(core[1]);
  if (reveal) {
    session.visit.reveals++;
    const items = (session.visit.items ||= {});
    if (!Object.hasOwn(Object.prototype, reveal[1])) {
      items[reveal[1]] = (items[reveal[1]] || 0) + 1;
      (session.visit.lastPickupAt ||= {})[reveal[1]] = time(line);
    }
  }
}
module.exports = { recordVisit };
