const { app, BrowserWindow, ipcMain, screen, Notification } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { lastCharacterSession, riftReportSessions } = require('./leagueHistory.cjs');
const { scanBindings, ingestLeagueLog } = require('./leagueLog.cjs');
const { readLeagueSnapshots } = require('./leagueSnapshots.cjs');
const { checkSavedWallet, readBalances } = require('./savedWallet.cjs');
const { credit } = require('./mapFarm.cjs');
const {
  gameClockAnchor,
  extendReportClock,
  historyReportSession,
  verifiedReportInstant,
} = require('./reportClockEvidence.cjs');
const defaults = {
  enabled: false,
  showQuote: true,
  showMiniQuote: true,
  scale: 1,
  opacity: 0.72,
  corner: 'left-below-party',
  display: 0,
  coins: ['gold', 'rivenstone', 'gloomsilver'],
};
function pickupName(id, catalog) {
  const match = /^([a-z0-9_]+)\.([1-4])\.([a-z0-9_]+)$/.exec(id);
  const upside = match && catalog?.sigils?.upsides?.[match[1]];
  if (upside) {
    const downside = catalog.sigils.downsides?.[match[3]];
    return [upside + ' Sigil', ['I', 'II', 'III', 'IV'][Number(match[2]) - 1], downside]
      .filter(Boolean)
      .join(' · ');
  }
  return catalog?.uniques?.[id]?.[0] || catalog?.bases?.[id] || id.replaceAll('_', ' ');
}
async function startTracker(
  area,
  preview = false,
  market = () => null,
  registerFarm = () => {},
  league,
  onLog,
) {
  const { probeGame, resolveGameFiles } = require('./gameFiles.cjs');
  const override = process.env.BROKEN_OATH_SAVED;
  let probe = {
    local: process.env.LOCALAPPDATA || path.join(app.getPath('home'), 'AppData', 'Local'),
  };
  let saved,
    activeLog,
    dir,
    nextProbe = 0;
  const { file, state, legacyFiles } = await readLeagueSnapshots(
    app.getPath('userData'),
    league.reportId,
    defaults,
  );
  const indexes = new Map();
  async function locate(probeNow) {
    if (probeNow && !override && Date.now() >= nextProbe) {
      nextProbe = Date.now() + 60000;
      probe = await probeGame().catch(() => probe);
    }
    const files = await resolveGameFiles(probe, state.gameFiles, override);
    saved = files.saved;
    activeLog = files.log;
    onLog(activeLog);
    dir = path.dirname(activeLog);
    if (state.gameFiles?.log === activeLog && state.gameFiles.saved === saved) return false;
    state.gameFiles = files;
    return true;
  }
  await locate(false);
  let hud,
    status = 'Waiting for game log',
    timer,
    closed = false,
    write = Promise.resolve();
  function save() {
    const body = JSON.stringify(state);
    write = write
      .catch(() => {})
      .then(async () => {
        await fs.writeFile(file + '.tmp', body);
        await fs.rename(file + '.tmp', file);
      });
    return write;
  }
  const { income, hudFarms } = await import('./income.mjs');
  registerFarm(
    async () => {
      const current = state.sessions[state.current];
      if (!current?.farm) return null;
      const log = await fs.stat(activeLog);
      const at = Math.trunc(log.mtimeMs);
      if (Date.now() - at > 86400000) return null;
      const farms = hudFarms(snapshot().sessions);
      const duration = farms.reduce((n, f) => n + f.duration, 0);
      if (!duration || !farms.every((f) => f.complete)) return null;
      const priced = income(farms, market()?.exchange || {});
      const coins = {};
      for (const farm of farms)
        for (const [id, coin] of Object.entries(farm.coins))
          coins[id] = (coins[id] || 0) + coin.gain;
      const silverHour = ((coins.gloomsilver || 0) * 3600000) / duration;
      const gold = coins.gold || 0,
        riven = coins.rivenstone || 0;
      const sessions = Object.values(state.sessions);
      const reset = Math.max(0, ...sessions.map((s) => s.hudFarm?.start || 0));
      const loot = {
        sigils: 0,
        core: 0,
        unique: 0,
        chase: 0,
        reds: 0,
        observed: 0,
        clearReports: 0,
      };
      const uniqueData = market()?.uniques;
      for (const s of sessions)
        for (const r of s.visits || []) {
          if (r.at - r.seconds * 1000 < reset || !r.pickups) continue;
          loot.observed++;
        }
      for (const event of sessions.flatMap((s) => s.lootEvents || [])) {
        if (event.at < reset) continue;
        if (event.type === 'sigil') loot.sigils += event.n;
        if (event.type === 'core') loot.core += event.n;
        if (event.type === 'item' && uniqueData?.[event.id]) loot.unique += event.n;
        if (
          event.type === 'item' &&
          require('../uniqueDrops.json')[event.id]?.flags?.includes('Chase')
        )
          loot.chase += event.n;
      }
      for (const report of sessions.flatMap((s) => s.clearReports || [])) {
        if (report.at < reset) continue;
        loot.clearReports++;
        loot.reds += report.pickups.redDrops;
      }
      if (!uniqueData) delete loot.unique;
      return {
        loot,
        currencies: Object.fromEntries(
          [
            ...new Set([
              'gloomsilver',
              'rivenstone',
              ...(state.settings.coins || []),
              ...Object.keys(coins),
            ]),
          ]
            .filter((id) => /^[a-z][a-z0-9_]{0,39}$/.test(id))
            .slice(0, 64)
            .map((id) => [id, coins[id] || 0]),
        ),
        duration,
        gold,
        goldHour: (gold * 3600000) / duration,
        riven,
        rivenHour: (riven * 3600000) / duration,
        silverHour,
        rate: priced.perHour,
        partial: priced.missing.length > 0,
        at,
      };
    },
    async () => {
      const session = lastCharacterSession(state);
      if (!session?.hero) return;
      const hero = { ...session.hero };
      const folder =
        session.characterFolder || (session.stashFile && path.dirname(session.stashFile));
      if (folder) {
        const displayName = await require('./steamPersona.cjs').steamPersona(folder);
        if (displayName) hero.displayName = displayName;
        // The UI's selected league is not evidence that the game saved a build there.
        const boundLeague = league.private ? league.id.slice(6) : league.id;
        if (session.gameLeague !== boundLeague) return hero.role ? hero : undefined;
        const profile = await require('./characterBuild.cjs')
          .characterBuild(
            path.join(saved, 'SaveGames', folder),
            hero,
            session.gameLeague,
            league.publicIds,
          )
          .catch(() => undefined);
        if (profile?.role)
          return {
            ...profile,
            build: { ...profile.build, gameLeague: league.reportId },
            displayName: hero.displayName,
          };
      }
      return hero.role ? hero : undefined;
    },
    () => {
      const current = state.sessions[state.current];
      const farm = current?.hudFarm || current?.farm;
      const farms = hudFarms(snapshot().sessions);
      const gold = { at: 0, earned: 0, pickups: 0, intervals: 0, hud: 0 };
      for (const f of farms) {
        gold.hud += f.coins.gold?.gain || 0;
        if (!f.goldComparison) continue;
        for (const k of ['earned', 'pickups', 'intervals']) gold[k] += f.goldComparison[k];
        gold.at = Math.max(gold.at, f.goldComparison.at);
      }
      return {
        at: Date.now(),
        state: !current
          ? 'waiting'
          : current.mapOffset !== current.offset
            ? 'catchup'
            : farm?.open != null
              ? 'rift'
              : 'outside',
        rifts: Object.values(state.sessions)
          .flatMap((s) => s.farm?.riftAudits || [])
          .sort((a, b) => a.start - b.start)
          .slice(-12),
        gold: gold.intervals ? gold : undefined,
        events: Object.values(state.sessions)
          .flatMap((s) =>
            (s.farm?.currencyEvents || []).flatMap(([wall, ...event]) => {
              const at = verifiedReportInstant(wall, s);
              return [[at ?? wall, ...event]];
            }),
          )
          .filter(([at]) => at >= Date.now() - 7 * 86400000)
          .sort((a, b) => a[0] - b[0])
          .slice(-24),
      };
    },
    () => {
      const character = lastCharacterSession(state);
      const name = character?.hero?.name;
      const recorded = riftReportSessions(state, character);
      if (!recorded) return null;
      const sessions = recorded
        .map(historyReportSession)
        .filter((s) => s.visits?.length || s.clearReports?.length || s.lootEvents?.length);

      const quotes = market()?.lootQuotes;
      const used = new Set(sessions.flatMap((s) => (s.lootEvents || []).map((e) => e.id)));
      for (const s of sessions)
        for (const v of s.visits || [])
          for (const id of Object.keys(v.pickups?.valuedItems || {})) used.add(id);
      return {
        sessions,
        league: league.reportId,
        gameLeague:
          require('./characterBuild.cjs').reportGameLeague(
            character?.gameLeague,
            league.publicIds,
          ) ??
          (league.private && character?.gameLeague === league.id.slice(6)
            ? league.reportId
            : undefined),
        ...(name &&
          !sessions.length && {
            emptyHistory: {
              lastLogAt: character.end,
              lastLogReportAt: verifiedReportInstant(character.end, character),
              openVisit: character === state.sessions[state.current] && Boolean(character.visit),
            },
          }),
        selectedAt: league.periods.at(-1).at,
        hero: name,
        quoteDate: market()?.date,
        lootQuotes: {
          manual: quotes?.manual,
          referenceLeague: quotes?.referenceLeague,
          offline: quotes?.offline,
          league: quotes?.league,
          leagueStart: quotes?.leagueStart,
          coins: quotes?.coins,
          items: Object.fromEntries(
            Object.entries(quotes?.items || {}).filter(([id]) => used.has(id)),
          ),
        },
      };
    },
  );
  function snapshot() {
    return {
      sessions: Object.entries(state.sessions)
        .filter(([, s]) => s.date || Number.isFinite(s.start))
        .map(([id, s]) => ({
          id,
          date: s.date || new Date(s.start).toISOString().slice(0, 10),
          visits: s.reportClockWindows?.length
            ? historyReportSession({ visits: s.visits, reportClockWindows: s.reportClockWindows })
                .visits
            : s.visits,
          clearReports: s.clearReports,
          lootEvents: s.lootEvents,
          hudFarm: s.hudFarm && {
            ...s.hudFarm,
            end: s.hudFarm.open != null ? s.end : s.hudFarm.end,
            duration:
              s.hudFarm.duration +
              (s.hudFarm.open != null
                ? Math.max(0, (s.end ?? s.hudFarm.open) - s.hudFarm.open)
                : 0),
            complete: s.mapOffset === s.offset,
          },
          coins: s.coins,
          start: s.start,
          end: s.end,
          minutes: s.minutes,
          farm: s.farm && {
            coins: s.farm.coins,
            goldComparison: s.farm.goldComparison,
            marketSales: s.farm.marketSales,
            lastItem: s.farm.lastItem,
            minutes: s.farm.minutes,
            itemMinutes: s.farm.itemMinutes,
            start: s.farm.start,
            end: s.farm.open != null ? s.end : s.farm.end,
            duration:
              s.farm.duration +
              (s.farm.open != null ? Math.max(0, (s.end || s.farm.open) - s.farm.open) : 0),
            complete: s.mapOffset === s.offset,
          },
          complete: s.timelineOffset === s.offset,
        })),
      lootQuotes: market()?.lootQuotes,
      pickupNames: Object.fromEntries(
        Object.values(state.sessions).flatMap((s) =>
          [s.farm?.lastItem, s.hudFarm?.lastItem]
            .filter(Boolean)
            .map(({ id }) => [id, pickupName(id, market())]),
        ),
      ),
      exchange: market()?.exchange || {},
      quoteDate: market()?.date,
      defaultCoins: defaults.coins,
      settings: state.settings,
      status,
      current: state.current,
      legacyAvailable: legacyFiles.length > 0,
      currentVisit: state.sessions[state.current]?.visit,
    };
  }
  let gamePoint;
  let gameActive = preview;
  app.on('game-foreground', (active, point) => {
    if (point) gamePoint = screen.screenToDipPoint(point);
    if (!preview && gameActive !== active) {
      gameActive = active;
      configure();
    }
  });
  let measuredHeight, measuredWidth;
  ipcMain.on('hud-size', (event, width, value) => {
    if (
      !hud ||
      event.sender !== hud.webContents ||
      !Number.isFinite(width) ||
      width < 1 ||
      !Number.isFinite(value)
    )
      return;
    const height = Math.ceil(value);
    if (height < 1 || height > 1800 || (height === measuredHeight && width === measuredWidth))
      return;
    measuredHeight = height;
    measuredWidth = Math.ceil(width);
    if (hud.isVisible()) configure();
  });
  let dragTimer, drag;
  function dragTo(point) {
    if (!drag || !hud?.isVisible()) return;
    const rect = screen.getDisplayNearestPoint(point).workArea;
    const [w, h] = hud.getSize();
    hud.setPosition(
      Math.max(rect.x, Math.min(rect.x + rect.width - w, point.x - drag.x)),
      Math.max(rect.y, Math.min(rect.y + rect.height - h, point.y - drag.y)),
      false,
    );
  }
  app.on('hud-drag', ({ down, x, y }) => {
    clearInterval(dragTimer);
    const point = screen.screenToDipPoint({ x, y });
    if (down && hud?.isVisible()) {
      const bounds = hud.getBounds();
      drag = { x: point.x - bounds.x, y: point.y - bounds.y };
      dragTimer = setInterval(() => dragTo(screen.getCursorScreenPoint()), 16);
    } else if (drag && hud?.isVisible()) {
      dragTo(point);
      const bounds = hud.getBounds();
      const display = screen.getDisplayMatching(bounds);
      Object.assign(state.settings, {
        corner: 'custom',
        display: display.id,
        offsetX: bounds.x - display.workArea.x,
        offsetY: bounds.y - display.workArea.y,
      });
      save().catch(console.error);
      drag = null;
    }
  });
  function configure() {
    if (closed || app.isQuitting) return;
    const s = state.settings;
    if (!s.enabled || !gameActive) {
      clearInterval(dragTimer);
      drag = null;
      hud?.hide();
      return;
    }
    if (!hud) {
      hud = new BrowserWindow({
        transparent: true,
        frame: false,
        focusable: false,
        skipTaskbar: true,
        resizable: false,
        show: false,
        hasShadow: false,
        webPreferences: {
          preload: path.join(__dirname, '../preload.cjs'),
          contextIsolation: true,
          sandbox: true,
        },
      });
      hud.once('closed', () => {
        hud = null;
        clearInterval(dragTimer);
        drag = null;
        measuredHeight = measuredWidth = undefined;
      });
      hud.setIgnoreMouseEvents(true);
      app.emit('hud-window', hud.getNativeWindowHandle().readUInt32LE(0));
      hud.loadFile(path.join(__dirname, '../dist/index.html'), { query: { hud: '1' } });
    }
    const rect =
      screen.getAllDisplays().find((d) => d.id === s.display)?.workArea ||
      (gamePoint ? screen.getDisplayNearestPoint(gamePoint).workArea : area());
    const width = Math.min(
        rect.width,
        s.showGraphs === false && measuredWidth ? measuredWidth : Math.round(336 * s.scale),
      ),
      height = Math.min(
        rect.height,
        measuredHeight || Math.round((176 + 22 * s.coins.length) * s.scale),
      );
    const maxX = rect.width - width;
    const maxY = rect.height - height;
    const custom = s.corner === 'custom';
    const offsetX = custom ? s.offsetX || 0 : s.corner.endsWith('right') ? maxX - 10 : 10;
    const offsetY = custom
      ? s.offsetY || 0
      : s.corner === 'left-below-party'
        ? Math.max(10, Math.min(Math.round(rect.height * 0.44), maxY - 10))
        : s.corner.startsWith('bottom')
          ? maxY - 10
          : 10;
    hud.setBounds({
      width,
      height,
      x: rect.x + Math.max(0, Math.min(offsetX, maxX)),
      y: rect.y + Math.max(0, Math.min(offsetY, maxY)),
    });
    hud.setOpacity(s.opacity);
    hud.showInactive();
    hud.setAlwaysOnTop(true, 'screen-saver');
    hud.moveTop();
  }
  app.on('toggle-farm-hud', () => {
    state.settings.enabled = !state.settings.enabled;
    configure();
    save().catch(console.error);
  });
  ipcMain.handle('hud-log-preview', () => require('./walletSample.cjs').walletSample(activeLog));
  ipcMain.handle('legacy-rifts', async () => {
    const snapshots = [];
    for (const legacy of legacyFiles) {
      try {
        const previous = JSON.parse(await fs.readFile(legacy, 'utf8'));
        snapshots.push(
          Object.values(previous.sessions || {}).map(({ visits, clearReports, lootEvents }) => ({
            visits,
            clearReports,
            lootEvents,
          })),
        );
      } catch {
        snapshots.push(null);
      }
    }
    return snapshots;
  });
  ipcMain.handle('personal-stats', () => ({
    ...snapshot(),
    displays: screen.getAllDisplays().map((d) => ({ id: d.id, name: d.label || String(d.id) })),
  }));
  ipcMain.handle('reset-hud-stats', async () => {
    const id = state.current;
    const session = state.sessions[id];
    if (!session) return false;
    // The active index belongs to the polling loop; do not mutate a shared scan cursor here.
    const index = indexes.get(activeLog);
    if (!index || (await fs.stat(activeLog)).size !== index.end) return false;
    const latest = index?.ranges.at(-1);
    const selected = league.private ? league.id.slice(6) : league.id;
    if (
      !latest ||
      latest.league !== selected ||
      index.end !== index.size ||
      index.id + '-' + latest.start !== id ||
      session.offset !== index.end
    )
      return false;
    const at = session.end;
    session.hudStartOffset = index.end;
    session.hudFarm = {
      coins: {},
      minutes: {},
      duration: 0,
      start: at,
      end: at,
      open: session.farm?.open != null ? at : null,
    };
    await save();
    return true;
  });
  const playOfferSound = () => app.emit('offer-sound', state.settings.offerVolume ?? 0.5);
  ipcMain.handle('preview-offer-sound', () => {
    playOfferSound();
  });
  ipcMain.handle('personal-hud', async (_, value) => {
    if (!value || typeof value !== 'object') return;
    value = { ...state.settings, ...value };
    state.settings = {
      enabled: value.enabled === true,
      offerVolume: Number.isFinite(value.offerVolume)
        ? Math.min(1, Math.max(0, value.offerVolume))
        : 0.5,
      showGraphs: value.showGraphs !== false,
      showQuote: value.showQuote !== false,
      showMiniQuote: value.showMiniQuote !== false,
      showRiftSummary: value.showRiftSummary === true,
      showMarketIncome: value.showMarketIncome === true,
      offerAlerts: value.offerAlerts !== false,
      scale: Math.max(0.7, Math.min(2, Number(value.scale) || 1)),
      opacity: Math.max(0.3, Math.min(1, Number(value.opacity) || 0.88)),
      offsetX: Number(value.offsetX) || 0,
      offsetY: Number(value.offsetY) || 0,
      corner: [
        'custom',
        'left-below-party',
        'top-left',
        'top-right',
        'bottom-left',
        'bottom-right',
      ].includes(value.corner)
        ? value.corner
        : defaults.corner,
      display: Number(value.display) || 0,
      coins: [
        ...new Set(
          (Array.isArray(value.coins) ? value.coins : defaults.coins).filter(
            (x) => typeof x === 'string' && /^[a-z0-9_]{1,48}$/.test(x),
          ),
        ),
      ].slice(0, 8),
    };
    await save();
    configure();
    hud?.webContents.send('hud-settings-updated');
  });
  async function checkOffers(active) {
    const catalog = market();
    if (!active?.stashFile || !catalog?.rivenOffers || state.offerWatch?.date === catalog.date)
      return false;
    const previous = state.offerWatch;
    const offers = catalog.rivenOffers;
    const seen = new Set(previous?.ids || []);
    const fresh = offers.filter((o) => !seen.has(o.id));
    if (previous && fresh.length && state.settings.offerAlerts !== false && !preview) {
      const file = path.join(saved, 'SaveGames', active.stashFile + '.sav');
      const balance = readBalances(await fs.readFile(file))?.gloomsilver;
      if (balance == null) return false;
      const best = fresh
        .filter((o) => o.cost <= balance)
        .sort((a, b) => a.cost / a.count - b.cost / b.count)[0];
      if (best && Notification.isSupported()) {
        playOfferSound();
        new Notification({
          silent: true,
          title: 'Rivenstone · ' + best.seller,
          body: best.count + ' Rivenstone · ' + best.cost + ' Gloomsilver',
        }).show();
      }
    }
    state.offerWatch = {
      date: catalog.date,
      ids: [...new Set([...seen, ...offers.map((o) => o.id)])].slice(-20000),
    };
    return true;
  }
  async function tick() {
    const previousExit = state.sessions[state.current]?.visits?.at(-1)?.at;
    let changed = false,
      catchup = false;
    try {
      changed = await locate(true);
      const files = (await fs.readdir(dir))
        .filter(
          (n) => n === path.basename(activeLog) || /^BrokenOath-backup-[\d.-]+\.log$/i.test(n),
        )
        .sort();
      const paths = new Set(files.map((name) => path.join(dir, name)));
      for (const full of indexes.keys()) if (!paths.has(full)) indexes.delete(full);
      let current = null;
      for (const full of paths) {
        const index = await scanBindings(full, indexes.get(full));
        if (index) indexes.set(full, index);
        else indexes.delete(full);
        const result = await ingestLeagueLog(full, index, state, league);
        changed ||= result.changed;
        catchup ||= result.pending;
        if (full === activeLog) current = result.current;
      }
      if (state.current !== current) {
        state.current = current;
        changed = true;
      }
      const active = state.sessions[state.current];
      if (changed && active)
        changed = extendReportClock(active, await gameClockAnchor(activeLog)) || changed;
      if (active?.stashFile && active.offset >= (await fs.stat(activeLog)).size - 1)
        changed =
          (await checkSavedWallet(path.join(saved, 'SaveGames'), active, credit)) || changed;
      changed = (await checkOffers(active)) || changed;
      status = files.length ? 'Reading local game logs' : 'Waiting for game log';
      catchup ||= changed;
    } catch (e) {
      status = e.code === 'ENOENT' ? 'Waiting for game log' : 'Game log unavailable';
    }
    try {
      if (changed) {
        await save();
        const latest = state.sessions[state.current]?.visits?.at(-1);
        if (latest?.at != null && latest.at !== previousExit)
          app.emit('rift-visit-recorded', latest.reportAt);
      }
    } catch {
      status = 'Could not save statistics';
    }
    if (!closed) timer = setTimeout(tick, catchup ? 600 : 4000);
  }
  app.once('before-quit', () => {
    closed = true;
    clearInterval(dragTimer);
    clearTimeout(timer);
  });
  configure();
  tick();
}
module.exports = { startTracker };
