const {
  app,
  BrowserWindow,
  ipcMain,
  screen,
  Tray,
  Menu,
  shell,
  globalShortcut,
  protocol,
} = require('electron');
const { spawn } = require('node:child_process');
const readline = require('node:readline');
const path = require('node:path');
const gameArt = require('./local-game-art.cjs');
const { scanReport, submitScanReport } = require('./personal/scanReport.cjs');
const scanUsageUrl = require('./personal/usage-endpoint.json').url;
const { createLoginStartup, isLoginStartupUninstall } = require('./personal/loginStartup.cjs');
const { supportedLanguages, resolveUiLanguage } = require('./personal/systemLanguage.cjs');
const { lotPreviewBounds } = require('./personal/lotPreviewBounds.cjs');
const { scannerRecovery } = require('./personal/scannerRecovery.cjs');
const { createCaptureHandoff } = require('./personal/captureHandoff.cjs');
const { hasBuildLink, shouldRunStartupUpdate } = require('./personal/startupLaunch.cjs');
protocol.registerSchemesAsPrivileged([
  { scheme: gameArt.scheme, privileges: { standard: true, secure: true } },
]);
if (process.platform === 'win32') {
  if (app.commandLine.hasSwitch('disable-gpu')) app.disableHardwareAcceleration();
  app.setAppUserModelId('dev.khassgit.oathpricecheck');
}
const windowIcon = path.join(__dirname, 'dist/oath.ico');
let marketWindow, tray, win, worker, latestCatalog, latestItem;
let latestScanFailure, reportPayload;
const replay = process.argv.find((s) => s.startsWith('--tooltip-file='));
const testMode = Boolean(replay) || process.argv.includes('--test-windows');
if (testMode && !app.commandLine.hasSwitch('user-data-dir')) {
  app.setPath('userData', path.join(app.getPath('temp'), 'oath-pricecheck-test-profile'));
}
function windowArea() {
  if (!testMode) return screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  return screen
    .getAllDisplays()
    .reduce((right, display) =>
      display.bounds.x + display.bounds.width > right.bounds.x + right.bounds.width
        ? display
        : right,
    ).workArea;
}
function testPosition(area, width, height) {
  return {
    x: area.x + Math.max(0, area.width - width - 12),
    y: area.y + Math.max(0, Math.round((area.height - height) / 2)),
  };
}
function reveal(window) {
  if (testMode) window.showInactive();
  else {
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
  }
}
if (isLoginStartupUninstall(process.argv)) {
  // Called by the per-user NSIS uninstaller before it removes this executable.
  // Never run the updater, scanner or first-run UI for this internal command.
  app
    .whenReady()
    .then(() => {
      const { failed } = createLoginStartup(app, { testMode })(false);
      app.exit(failed ? 1 : 0);
    })
    .catch(() => app.exit(1));
} else if (!app.requestSingleInstanceLock()) app.quit();
else {
  let dispatchLaunch;
  let pendingBuildLink;
  const startupNavigation = new AbortController();
  app.on('second-instance', (_, args) => {
    if (dispatchLaunch) return dispatchLaunch(args);
    if (!hasBuildLink(args)) return;
    pendingBuildLink = args;
    // Open the requested build instead of silently consuming it in an installer relaunch.
    startupNavigation.abort();
  });
  app.whenReady().then(async () => {
    const updater = testMode ? null : require('./updater.cjs');
    if (
      updater &&
      shouldRunStartupUpdate({
        args: process.argv,
        platform: process.platform,
        isPackaged: app.isPackaged,
        pendingBuildLink,
      })
    ) {
      const progress = require('./personal/startupUpdateProgress.cjs').startupProgress(
        app,
        BrowserWindow,
        windowIcon,
      );
      if (await updater.startup(app, progress.show, startupNavigation.signal)) return;
      await progress.close();
    }
    const artCache = testMode
      ? path.join(app.getPath('userData'), 'game-art')
      : path.join(process.env.LOCALAPPDATA || app.getPath('userData'), 'oath.tools', 'game-art');
    const readOfficialArt = require('./official-game-art.cjs').createOfficialGameArt(
      path.join(app.getPath('userData'), 'official-game-art'),
      testMode ? undefined : (url, options) => require('electron').net.fetch(url, options),
    );
    gameArt.registerGameArt(
      protocol,
      artCache,
      path.join(__dirname, 'dist/market-art'),
      undefined,
      readOfficialArt,
    );
    const { logBoundary, privateMarket } = require('./personal/leagueHistory.cjs');
    let activeLog;
    const league = await require('./leagueSettings.cjs').loadLeagueSettings(
      app,
      ipcMain,
      async () => {
        if (!activeLog) {
          const { probeGame, resolveGameFiles } = require('./personal/gameFiles.cjs');
          const probe = await probeGame().catch(() => ({ local: process.env.LOCALAPPDATA }));
          let last;
          try {
            last = JSON.parse(
              await require('node:fs/promises').readFile(
                path.join(app.getPath('userData'), 'personal-stats-v1.json'),
                'utf8',
              ),
            ).gameFiles;
          } catch {
            // Probe the installed game paths when no cached location is available.
          }
          activeLog = (await resolveGameFiles(probe, last, process.env.BROKEN_OATH_SAVED)).log;
        }
        return logBoundary(activeLog);
      },
    );
    require('./wiki-data.cjs').registerWikiData(ipcMain, app.getPath('userData'), (url, options) =>
      require('electron').net.fetch(url, options),
    );
    let readHud = () => undefined;
    let farmSample = () => null;
    let heroSample = () => undefined;
    let readHistory;
    let lastUpdate;
    const { startUsage } = require('./personal/usage.cjs');
    const recordScan = startUsage(
      app,
      ipcMain,
      testMode,
      () => farmSample(),
      () => heroSample(),
      () => readHud(),
      () => lastUpdate,
      () => readHistory?.(),
      { league: league.reportId, selectedAt: league.periods.at(-1).at },
    );
    require('./personal/tracker.cjs')
      .startTracker(
        windowArea,
        testMode,
        () =>
          league.private
            ? privateMarket(latestCatalog, league.rates(), league.marketLeague)
            : latestCatalog,
        (read, readHero, diagnostics, history) => {
          readHistory = history;
          readHud = diagnostics;
          farmSample = read;
          heroSample = readHero;
        },
        league,
        (log) => {
          activeLog = log;
        },
      )
      .catch(console.error);
    const overlayHeight = (area) => Math.max(360, Math.min(1160, area.height - 16));
    const area = windowArea();
    let monitorHeight = area.height;
    win = new BrowserWindow({
      width: Math.min(area.width, 470),
      height: overlayHeight(area),
      ...(testMode && testPosition(area, Math.min(area.width, 470), overlayHeight(area))),
      focusable: !testMode,
      minWidth: 345,
      minHeight: 360,
      frame: false,
      transparent: true,
      hasShadow: false,
      icon: windowIcon,
      skipTaskbar: true,
      alwaysOnTop: true,
      show: false,
      autoHideMenuBar: true,
      webPreferences: {
        autoplayPolicy: 'no-user-gesture-required',
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (event) => event.preventDefault());
    let preview,
      currentPreview,
      previewSerial = 0,
      previewReady = false;
    const hidePreview = () => {
      currentPreview = null;
      if (preview?.isVisible()) preview.hide();
    };
    const positionPreview = (height) => {
      if (!currentPreview || !previewReady || !win.isVisible()) return;
      const owner = win.getContentBounds();
      const display = screen.getDisplayMatching(owner);
      const fullscreenHub =
        marketWindow?.isFullScreen() &&
        screen.getDisplayMatching(marketWindow.getBounds()).id === display.id;
      const bounds = lotPreviewBounds({
        owner,
        area: display.workArea,
        anchor: currentPreview,
        height,
        zoom: win.webContents.getZoomFactor(),
        preferInside: Boolean(fullscreenHub || searchRestoreBounds),
      });
      if (!bounds) {
        preview.hide();
        return;
      }
      preview.setBounds(bounds);
      preview.showInactive();
    };
    ipcMain.on('lot-ready', (event) => {
      if (event.sender !== preview?.webContents) return;
      previewReady = true;
      if (currentPreview) preview.webContents.send('overlay-data', currentPreview);
    });
    ipcMain.on('lot-height', (event, serial, height) => {
      if (
        event.sender === preview?.webContents &&
        serial === previewSerial &&
        Number.isFinite(height)
      )
        positionPreview(height);
    });
    ipcMain.on('lot-preview', (event, data) => {
      if (event.sender !== win.webContents) return;
      if (!data || !Number.isFinite(data.y)) {
        hidePreview();
        return;
      }
      currentPreview = { ...data, kind: 'lot-preview', serial: ++previewSerial };
      if (!preview) {
        preview = new BrowserWindow({
          width: 368,
          height: 300,
          frame: false,
          show: false,
          focusable: false,
          skipTaskbar: true,
          resizable: false,
          parent: win,
          alwaysOnTop: true,
          backgroundColor: '#192733',
          webPreferences: {
            preload: path.join(__dirname, 'preload.cjs'),
            sandbox: true,
            contextIsolation: true,
            nodeIntegration: false,
          },
        });
        preview.setIgnoreMouseEvents(true);
        preview.setAlwaysOnTop(true, 'screen-saver');
        preview.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
        preview.webContents.on('will-navigate', (e) => e.preventDefault());

        preview.on('closed', () => {
          preview = null;
          previewReady = false;
        });
        preview.loadFile(path.join(__dirname, 'dist/index.html'), {
          query: { 'lot-preview': '1' },
        });
      } else if (previewReady) preview.webContents.send('overlay-data', currentPreview);
    });
    for (const action of ['hide', 'blur', 'move', 'resize']) win.on(action, hidePreview);
    const captureHandoff = createCaptureHandoff();
    for (const event of ['show', 'minimize', 'restore', 'closed']) {
      win.on(event, captureHandoff.cancel);
    }
    const hideOverlay = () => {
      captureHandoff.cancel();
      win.hide();
    };
    const showOverlay = () => {
      captureHandoff.cancel();
      reveal(win);
    };
    const fs = require('node:fs');
    const settingsPath = path.join(app.getPath('userData'), 'hotkeys.json');
    const defaults = {
      capture: 'Ctrl+D',
      overlay: 'Ctrl+Shift+D',
      trade: 'Ctrl+Shift+F',
      home: '',
      guides: '',
      hudSettings: '',
      market: '',
      ladder: '',
      hud: 'Ctrl+Shift+H',
    };
    const actions = {
      hud: () => app.emit('toggle-farm-hud'),
      home: () => openSection('home'),
      guides: () => openSection('guides'),
      hudSettings: () => openSection('hud'),
      overlay: showOverlay,
      trade: startTrade,
      market: () => openSection('market'),
      ladder: () => openSection('ladder'),
    };
    let bindings = { ...defaults };
    try {
      Object.assign(bindings, JSON.parse(fs.readFileSync(settingsPath, 'utf8')));
    } catch {
      // Keep the default bindings when the saved settings cannot be read.
    }
    function captureBindingProblem(key) {
      if (typeof key !== 'string') return;
      if (key.toLowerCase() === 'ctrl+c') return 'game-copy';
      if (/(?:^|\+)F12$/i.test(key)) return 'windows-reserved';
    }
    function bindingSnapshot() {
      const captureWarning = captureBindingProblem(bindings.capture);
      return { ...bindings, captureWarning };
    }
    function activeCaptureKey() {
      return testMode || captureBindingProblem(bindings.capture) ? '' : bindings.capture;
    }
    function captureKey() {
      if (worker?.stdin.writable)
        worker.stdin.write(
          JSON.stringify({
            type: 'capture-key',
            key: activeCaptureKey(),
            overlay: compactBounds ? 0 : win.getNativeWindowHandle().readUInt32LE(0),
            searchWindow: compactBounds ? 0 : win.getNativeWindowHandle().readUInt32LE(0),
          }) + '\n',
        );
    }
    const active = new Map();
    function bind(action, key) {
      if (testMode || !key) return true;
      if (!globalShortcut.register(key, actions[action])) return false;
      active.set(action, key);
      return true;
    }
    for (const action of Object.keys(actions)) {
      if (!bind(action, bindings[action])) bindings[action] = '';
    }
    ipcMain.handle('key-bindings', (_, change) => {
      if (!change || testMode) return bindingSnapshot();
      const { action, key } = change;
      if (
        !Object.hasOwn(defaults, action) ||
        typeof key !== 'string' ||
        (key &&
          !/^F(?:[1-9]|1[0-9]|2[0-4])$/.test(key) &&
          !/^(?:(?:Ctrl|Alt|Shift)\+)+(?:[A-Z0-9]|F(?:[1-9]|1[0-9]|2[0-4]))$/.test(key))
      )
        return { error: true };
      const reason = action === 'capture' && captureBindingProblem(key);
      if (reason) return { error: true, reason };
      if (key && Object.entries(bindings).some(([a, k]) => a !== action && k === key))
        return { error: true };
      const old = active.get(action);
      if (key !== old && key) {
        if (action === 'capture') {
          if (key !== bindings.capture) {
            if (!globalShortcut.register(key, () => {})) return { error: true };
            globalShortcut.unregister(key);
          }
        } else if (!bind(action, key)) return { error: true };
      }
      if (old && old !== key) {
        globalShortcut.unregister(old);
        if (!key) active.delete(action);
      }
      bindings[action] = key;
      fs.writeFileSync(settingsPath + '.tmp', JSON.stringify(bindings));
      fs.renameSync(settingsPath + '.tmp', settingsPath);
      captureKey();
      tray.setToolTip('oath.tools' + (activeCaptureKey() ? ' · ' + activeCaptureKey() : ''));
      return bindingSnapshot();
    });
    ipcMain.handle('copy-build-link', (_, id, source = league.id) => {
      if (typeof id !== 'string' || !/^[a-f0-9]{16}$/.test(id)) throw Error('Invalid character ID');
      if (typeof source !== 'string' || !/^[a-z0-9-]+$/.test(source)) throw Error('Invalid league');
      require('electron').clipboard.writeText('oathtools://build/' + source + '/' + id);
    });
    ipcMain.on('reload-wiki', (event) => {
      if (event.sender === marketWindow?.webContents) event.sender.reloadIgnoringCache();
    });
    let target;
    let hubReady = false;
    const pinPath = path.join(app.getPath('userData'), 'main-window-on-top.txt');
    let pinMain = false;
    try {
      pinMain = fs.readFileSync(pinPath, 'utf8').trim() !== 'false';
    } catch (error) {
      if (error.code !== 'ENOENT') console.error('Cannot read main window setting', error);
    }
    const loginStartup = createLoginStartup(app, { testMode });
    ipcMain.handle('login-startup', (event, enabled) => {
      if (event.sender !== win.webContents && event.sender !== marketWindow?.webContents) return;
      return loginStartup(enabled);
    });
    ipcMain.handle('main-window-on-top', (event, enabled) => {
      if (event.sender !== win.webContents && event.sender !== marketWindow?.webContents) return;
      if (typeof enabled === 'boolean' && enabled !== pinMain) {
        fs.writeFileSync(pinPath + '.tmp', String(enabled));
        fs.renameSync(pinPath + '.tmp', pinPath);
        pinMain = enabled;
        marketWindow?.setAlwaysOnTop(enabled);
        if (compactBounds) win.setAlwaysOnTop(enabled);
      }
      return pinMain;
    });
    function openMarket() {
      if (marketWindow && !marketWindow.isDestroyed()) {
        if (hubReady) reveal(marketWindow);
        return;
      }
      const area = windowArea();
      const width = Math.min(1120, Math.floor(area.width * 0.88)),
        height = Math.min(760, Math.floor(area.height * 0.85));
      marketWindow = new BrowserWindow({
        x: Math.round(area.x + (area.width - width) / 2),
        y: Math.round(area.y + (area.height - height) / 2),
        width,
        height,
        ...(testMode && testPosition(area, width, height)),
        show: false,
        focusable: !testMode,
        minWidth: 550,
        minHeight: 400,
        icon: windowIcon,
        skipTaskbar: false,
        frame: false,
        fullscreenable: true,
        alwaysOnTop: pinMain,
        backgroundColor: '#141923',
        webPreferences: {
          preload: path.join(__dirname, 'preload.cjs'),
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
        },
      });
      const hub = marketWindow;
      hub.webContents.on('before-input-event', (event, input) => {
        if (input.type === 'keyDown' && input.key === 'Escape' && hub.isFullScreen()) {
          event.preventDefault();
          hub.setFullScreen(false);
        }
      });
      hubReady = false;
      hub.once('ready-to-show', () => {
        if (hub.isDestroyed()) return;
        hubReady = true;
        reveal(hub);
      });
      let lastRecovery = -Infinity;
      let stalled;
      function clearStall() {
        clearTimeout(stalled);
      }
      function recover() {
        clearStall();
        if (app.isQuitting || hub.isDestroyed()) return;
        if (Date.now() - lastRecovery < 30000) {
          hub.destroy();
          return;
        }
        lastRecovery = Date.now();
        hub.webContents.reloadIgnoringCache();
      }
      hub.webContents.on('render-process-gone', (_, details) => {
        if (details.reason !== 'clean-exit') recover();
      });
      hub.on('unresponsive', () => {
        clearStall();
        stalled = setTimeout(recover, 8000);
      });
      hub.on('responsive', clearStall);
      hub.on('closed', clearStall);
      marketWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      marketWindow.webContents.on('will-navigate', (event) => event.preventDefault());
      marketWindow.on('closed', () => (marketWindow = null));
      marketWindow.loadFile(path.join(__dirname, 'dist/index.html'), { query: { economy: '1' } });
    }
    function openSection(section, item, fromFavorites = false) {
      captureHandoff.cancel();
      target = { kind: 'section', section, item, fromFavorites };
      if (marketWindow && !marketWindow.isDestroyed())
        marketWindow.webContents.send('overlay-data', target);
      openMarket();
    }
    let downloadedVersion = '';
    tray = new Tray(path.join(__dirname, 'dist/tray.png'));
    tray.setToolTip('oath.tools' + (activeCaptureKey() ? ' · ' + activeCaptureKey() : ''));
    const trayLabels = {
      ru: ['Открыть прайсчек', 'Рынок', 'Ладдер', 'Скрыть окно', 'Выход'],
      en: ['Open price check', 'Market', 'Ladder', 'Hide window', 'Quit'],
      zh: ['打开估价', '市场', '排行榜', '隐藏窗口', '退出'],
      ko: ['가격 확인 열기', '시장', '래더', '창 숨기기', '종료'],
    };
    const quitWithUpdate = {
      ru: 'Выход (обновить, если игра закрыта)',
      en: 'Quit (update if the game is closed)',
      zh: '退出（游戏关闭时更新）',
      ko: '종료 (게임이 닫혀 있으면 업데이트)',
    };
    function setTray(language) {
      const labels = trayLabels[language] || trayLabels.ru;
      tray.setContextMenu(
        Menu.buildFromTemplate([
          { label: labels[0], click: showOverlay },
          {
            label:
              { ru: 'Поиск предметов', en: 'Item search', zh: '物品搜索', ko: '아이템 검색' }[
                language
              ] || 'Item search',
            click: startTrade,
          },
          { label: labels[1], click: () => openSection('market') },
          { label: labels[2], click: () => openSection('ladder') },
          { label: labels[3], click: () => hideOverlay() },
          { type: 'separator' },
          {
            label: downloadedVersion ? quitWithUpdate[language] || quitWithUpdate.en : labels[4],
            click: () => (testMode ? app.quit() : updates('quit')),
          },
        ]),
      );
    }
    const languagePath = path.join(app.getPath('userData'), 'language.txt');
    const windowsLanguage = app.getPreferredSystemLanguages()[0] || app.getLocale();
    let savedLanguage = '';
    try {
      savedLanguage = fs.readFileSync(languagePath, 'utf8').trim();
    } catch {
      // Use the system language when the saved preference is unavailable.
    }
    const currentLanguage = () => resolveUiLanguage(savedLanguage, windowsLanguage);
    ipcMain.on('get-language', (event) => {
      event.returnValue = currentLanguage();
    });
    function applyLanguage(id) {
      if (!supportedLanguages.includes(id)) return;
      if (id !== savedLanguage) {
        fs.writeFileSync(languagePath + '.tmp', id);
        fs.renameSync(languagePath + '.tmp', languagePath);
        savedLanguage = id;
      }
      setTray(id);
    }
    setTray(currentLanguage());
    let compactBounds = null;
    function searchWindow(wide) {
      if (wide === Boolean(compactBounds)) return;
      const area = windowArea();
      if (wide) {
        compactBounds = win.getBounds();
        const width = Math.min(1120, Math.round(area.width * 0.94)),
          height = Math.min(800, Math.round(area.height * 0.9));
        win.setBounds({
          x: area.x + Math.round((area.width - width) / 2),
          y: area.y + Math.round((area.height - height) / 2),
          ...(testMode && testPosition(area, width, height)),
          width,
          height,
        });
      } else {
        const width = Math.min(compactBounds.width, area.width),
          height = Math.min(compactBounds.height, area.height);
        const x = Math.max(area.x, Math.min(compactBounds.x, area.x + area.width - width));
        const y = Math.max(area.y, Math.min(compactBounds.y, area.y + area.height - height));
        win.setBounds({ x, y, width, height });
        compactBounds = null;
      }
      win.setSkipTaskbar(!wide);
      win.setAlwaysOnTop(wide ? pinMain : true, wide ? 'normal' : 'screen-saver');
      captureKey();
      send({ kind: 'search-layout', wide });
    }
    function startTrade() {
      searchWindow(true);
      showOverlay();
      if (worker?.stdin.writable)
        worker.stdin.write(JSON.stringify({ type: 'trade-search' }) + '\n');
    }
    tray.on('click', () => openSection('home'));
    const hideSearch = () => {
      if (!compactBounds && !app.isQuitting && !win.isDestroyed() && win.isVisible()) hideOverlay();
    };
    // A native click in the game dismisses the compact price check.
    win.hookWindowMessage(0x8061, hideSearch);
    if (testMode) win.once('ready-to-show', () => win.showInactive());
    function send(data) {
      if (!win.isDestroyed()) win.webContents.send('overlay-data', data);
    }
    ipcMain.on('ready-update-request', (event) =>
      event.sender.send('ready-update', downloadedVersion),
    );
    const updates = testMode
      ? () => {}
      : updater.setup(
          (data) => {
            const nextVersion = data.action === 'install' ? data.version : '';
            if (nextVersion !== downloadedVersion) {
              downloadedVersion = nextVersion;
              setTray(currentLanguage());
              for (const window of BrowserWindow.getAllWindows()) {
                if (!window.isDestroyed())
                  window.webContents.send('ready-update', downloadedVersion);
              }
            }
            send(data);
            if (marketWindow && !marketWindow.isDestroyed())
              marketWindow.webContents.send('overlay-data', data);
          },
          app.getVersion(),
          requestUpdateInstall,
          (stage, target, code) => {
            lastUpdate = { stage, target, code, at: Date.now() };
          },
        );
    ipcMain.on('overlay-ready', (event) => {
      if (event.sender === marketWindow?.webContents) {
        updates('state');
        if (latestCatalog) event.sender.send('overlay-data', latestCatalog);
        if (target) event.sender.send('overlay-data', target);
        return;
      }
      if (event.sender !== win.webContents) return;
      updates('state');
      if (latestCatalog) send(latestCatalog);
      if (latestScanFailure) send(latestScanFailure);
      else if (latestItem) send(latestItem);
    });
    ipcMain.handle('scan-report', async (event, key) => {
      if (event.sender !== win.webContents || testMode || !app.isPackaged) return 'failed';
      if (!key || key !== reportPayload?.key) return 'needs-item';
      return submitScanReport(reportPayload, scanUsageUrl);
    });
    ipcMain.on('move-search-window', (event, x, y) => {
      if (event.sender === win.webContents && Number.isFinite(x) && Number.isFinite(y))
        win.setPosition(Math.round(x), Math.round(y));
    });
    let searchRestoreBounds;
    function toggleSearchScreen() {
      const current = win.getBounds();
      win.setBounds(searchRestoreBounds || screen.getDisplayMatching(current).bounds);
      searchRestoreBounds = searchRestoreBounds ? undefined : current;
    }
    ipcMain.on('mod-room', (event, needed) => {
      if (
        event.sender !== win.webContents ||
        !Number.isFinite(needed) ||
        needed <= 0 ||
        searchRestoreBounds ||
        win.isFullScreen()
      )
        return;
      const bounds = win.getBounds(),
        area = screen.getDisplayMatching(bounds).workArea;
      const height = Math.min(
        area.height,
        bounds.height + Math.ceil(needed * event.sender.getZoomFactor()),
      );
      if (height > bounds.height)
        win.setBounds({
          ...bounds,
          height,
          y: Math.max(area.y, Math.min(bounds.y, area.y + area.height - height)),
        });
    });
    win.webContents.on('before-input-event', (event, input) => {
      if (input.type === 'keyDown' && input.key === 'Escape' && searchRestoreBounds) {
        event.preventDefault();
        toggleSearchScreen();
      }
    });
    ipcMain.on('overlay-control', (_, action) => {
      if (['check', 'download', 'install'].includes(action)) updates(action);
      if (typeof action === 'string' && action.startsWith('lang-')) applyLanguage(action.slice(5));
      if (
        ['scan-evidence', 'search-rows'].includes(action) &&
        _.sender === win.webContents &&
        worker?.stdin.writable
      )
        worker.stdin.write(JSON.stringify({ type: action }) + '\n');
      if (_.sender === win.webContents && ['wide-search', 'compact-search'].includes(action))
        searchWindow(action === 'wide-search');
      if (action === 'search-back' && _.sender === win.webContents) {
        searchWindow(false);
        hideOverlay();
        if (marketWindow && !marketWindow.isDestroyed()) reveal(marketWindow);
        else openSection('home');
      }
      const target = BrowserWindow.fromWebContents(_.sender);
      if (target && (target === win || target === marketWindow)) {
        if (action === 'minimize-main') {
          if (target === win && !compactBounds) hideOverlay();
          else target.minimize();
        }
        if (action === 'fullscreen-main') {
          if (target === win) toggleSearchScreen();
          else target.setFullScreen(!target.isFullScreen());
        }
      }
      if (action === 'show-favorites') {
        searchWindow(true);
        showOverlay();
        send({ kind: 'show-favorites' });
      }
      if (action === 'trade-search') startTrade();
      if (action === 'github') shell.openExternal('https://github.com/KhassGit/oath.tools');
      if (action === 'issues') shell.openExternal('https://github.com/KhassGit/oath.tools/issues');
      if (action === 'home') openSection('home');
      if (action === 'market') openSection('market');
      if (action === 'bosses') openSection('market', { category: 'Дроп боссов' });
      if (action === 'game-patches')
        openSection('guides', { wiki: { mode: 'database', category: 'patchNotes' } });
      if (['ladder', 'guides', 'hud'].includes(action)) openSection(action);
      if (action === 'hide') hideOverlay();
      if (action === 'close') hideOverlay();
    });
    ipcMain.on('open-destination', (event, route) => {
      if (
        event.sender !== win.webContents ||
        !['home', 'market', 'guides', 'ladder', 'hud'].includes(route?.section)
      )
        return;
      const item =
        route.section === 'market' && route.uid
          ? [route.base, route.uid, route.rarity]
          : route.section === 'market' && typeof route.category === 'string'
            ? { category: route.category }
            : route.section === 'ladder' && route.hero
              ? { hero: route.hero }
              : route.section === 'guides' && route.wiki
                ? { wiki: route.wiki }
                : undefined;
      hideOverlay();
      openSection(route.section, item, true);
    });
    ipcMain.on('market-item', (event, item) => {
      if (
        event.sender !== win.webContents ||
        !Array.isArray(item) ||
        item.length !== 3 ||
        !item[0] ||
        !item.every((value) => typeof value === 'string' && value.length <= 160)
      )
        return;
      openSection('market', item);
    });
    ipcMain.on('market-trend', (event, selection) => {
      if (event.sender !== win.webContents || selection?.base !== latestItem?.base) return;
      target = { ...selection, kind: 'trend' };
      if (marketWindow && !marketWindow.isDestroyed())
        marketWindow.webContents.send('overlay-data', target);
      openMarket();
    });
    ipcMain.on('open-build', (event, code) => {
      if (
        event.sender === marketWindow?.webContents &&
        typeof code === 'string' &&
        /^BOP1\.[A-Za-z0-9_-]{1,100000}$/.test(code)
      )
        shell.openExternal('https://builder.lilshrimper.dev/build/character/#build=' + code);
    });
    ipcMain.on('appraise', (event, data) => {
      if (
        event.sender !== marketWindow?.webContents ||
        !Array.isArray(data?.items) ||
        data.items.length > 100 ||
        !worker?.stdin.writable
      )
        return;
      worker.stdin.write(
        JSON.stringify({ type: 'appraise', hero: data.hero, items: data.items }) + '\n',
      );
    });
    ipcMain.on('listing-card', (event, id) => {
      if (event.sender !== win.webContents || !worker?.stdin.writable) return;
      if (typeof id === 'string' || Number.isSafeInteger(id))
        worker.stdin.write(JSON.stringify({ type: 'listing-card', id }) + '\n');
    });
    ipcMain.on('market-lots', (event, selection) => {
      if (event.sender !== marketWindow?.webContents || !worker?.stdin.writable) return;
      if (!['base', 'uid', 'rarity'].every((k) => typeof selection?.[k] === 'string')) return;
      worker.stdin.write(JSON.stringify({ ...selection, type: 'market-lots' }) + '\n');
    });
    let activeGameSearch;
    function finishNativeGameSearch(requestId, result) {
      if (!activeGameSearch || activeGameSearch.requestId !== requestId) return;
      clearTimeout(activeGameSearch.timer);
      activeGameSearch = undefined;
      send({ kind: 'game-search-result', requestId, result });
      if (result !== 'submitted') showOverlay();
    }
    ipcMain.on('game-search', (event, query) => {
      if (event.sender !== win.webContents || !Number.isSafeInteger(query?.requestId)) return;
      const fail = (result) =>
        send({ kind: 'game-search-result', requestId: query.requestId, result });
      if (testMode) {
        fail('open-required');
        return;
      }
      if (activeGameSearch || !worker?.stdin.writable) {
        fail('unavailable');
        return;
      }
      if (
        ![query.name, query.mods].every(
          (s) =>
            typeof s === 'string' &&
            s.length <= 250 &&
            Array.from(s).every((char) => char >= ' ' && char !== '\x7f'),
        ) ||
        !(query.name.trim() || query.mods.trim())
      ) {
        fail('failed');
        return;
      }
      const deadline = Date.now() + 40000;
      const searchWorker = worker;
      const search = (activeGameSearch = {
        requestId: query.requestId,
        timer: setTimeout(() => finishNativeGameSearch(query.requestId, 'unavailable'), 40000),
      });
      hideOverlay();
      setTimeout(() => {
        if (app.isQuitting || activeGameSearch !== search) return;
        if (worker !== searchWorker || !worker?.stdin.writable) {
          finishNativeGameSearch(query.requestId, 'unavailable');
          return;
        }

        worker.stdin.write(
          JSON.stringify({
            type: 'game-search',
            requestId: query.requestId,
            deadline,
            name: query.name,
            mods: query.mods,
            submit: query.submit === true,
          }) + '\n',
        );
      }, 250);
    });
    ipcMain.on('pick-item', (_, data) => {
      if (
        data &&
        typeof data.base === 'string' &&
        typeof data.uid === 'string' &&
        worker?.stdin.writable
      )
        worker.stdin.write(
          JSON.stringify({ type: 'item', base: data.base, uid: data.uid, rarity: data.rarity }) +
            '\n',
        );
    });
    win.loadFile(path.join(__dirname, 'dist/index.html'));
    app.on('offer-sound', (volume) => {
      if (!win.isDestroyed()) win.webContents.send('offer-sound', volume);
    });
    let hudWindowId;
    function configureHud() {
      if (hudWindowId !== undefined && worker?.stdin.writable)
        worker.stdin.write(JSON.stringify({ type: 'hud-window', id: hudWindowId }) + '\n');
    }
    app.on('hud-window', (id) => {
      hudWindowId = id;
      configureHud();
    });
    function failed(message) {
      send({ kind: 'status', message });
      if (!win.isDestroyed()) reveal(win);
    }
    let awaitingScan = false;
    function scannerLine(line) {
      let data;
      try {
        data = JSON.parse(line);
      } catch {
        return;
      }
      if (data.kind === 'hud-drag') {
        app.emit('hud-drag', data);
        return;
      }
      if (data.kind === 'game-foreground') {
        app.emit('game-foreground', data.active, data.point);
        return;
      }
      if (data.kind === 'prepare-capture') {
        if (win.isDestroyed() || !worker?.stdin.writable || activeGameSearch) return;
        const wasVisible = win.isVisible() && !win.isMinimized();
        captureHandoff.prepare(data.id, wasVisible);
        if (wasVisible) win.hide();
        worker.stdin.write(
          JSON.stringify({ type: 'capture-ready', id: data.id, waitForGame: wasVisible }) + '\n',
        );
        return;
      }
      if (data.kind === 'capture-expired') {
        const expired = captureHandoff.expire(data.id);
        if (!expired || win.isDestroyed() || activeGameSearch) return;
        latestScanFailure = null;
        reportPayload = null;
        send({ kind: 'capture-expired' });
        if (expired.restore && !win.isVisible() && !win.isMinimized()) win.showInactive();
        return;
      }
      if (data.kind === 'market-lots' || data.kind === 'appraisal') {
        marketWindow?.webContents.send('overlay-data', data);
        return;
      }
      if (data.kind === 'catalog') {
        latestCatalog = data;
        marketWindow?.webContents.send('overlay-data', data);
      }
      if (data.kind === 'game-search-result') {
        finishNativeGameSearch(data.requestId, data.result);
        return;
      }
      if (data.kind === 'scanning') {
        captureHandoff.cancel();
        reportPayload = null;
        latestScanFailure = null;
        awaitingScan = true;
        searchWindow(false);
      } else if (awaitingScan && !data.background && ['item', 'unreadable'].includes(data.kind)) {
        awaitingScan = false;
        recordScan(data.kind === 'item', data);
      }
      if (!data.background && ['item', 'unreadable'].includes(data.kind)) {
        reportPayload = scanReport(data, app.getVersion());
        data.reportKey = reportPayload?.key;
      }
      if (data.kind === 'item') {
        latestItem = data;
        latestScanFailure = null;
      }
      if (data.kind === 'unreadable') {
        latestItem = null;
        delete data.export;
        data.appVersion = app.getVersion();
        latestScanFailure = data;
      }
      send(data);
      if (data.kind === 'scanning' || (replay && data.kind === 'item' && !data.background)) {
        if (testMode) {
          const area = windowArea();
          const [width, height] = win.getSize();
          win.setBounds({ ...testPosition(area, width, height), width, height });
          win.showInactive();
          return;
        }
        if (win.isMinimized()) win.restore();
        const cursor =
          data.kind === 'scanning'
            ? screen.screenToDipPoint({ x: data.x, y: data.y })
            : screen.getCursorScreenPoint();
        const bounds = screen.getDisplayNearestPoint(cursor).workArea;
        if (bounds.height !== monitorHeight) {
          win.setSize(win.getSize()[0], overlayHeight(bounds));
          monitorHeight = bounds.height;
        }
        const [w, h] = win.getSize();
        const clamp = (v, min, max) => Math.max(min, Math.min(v, max));
        const centerX = bounds.x + (bounds.width - w) / 2,
          centerY = bounds.y + (bounds.height - h) / 2;
        const towardCenter = (pointer, center) => Math.round(center + 0.3 * (pointer - center));
        win.setPosition(
          clamp(towardCenter(cursor.x - w / 2, centerX), bounds.x, bounds.x + bounds.width - w),
          clamp(towardCenter(cursor.y - h / 2, centerY), bounds.y, bounds.y + bounds.height - h),
        );
        win.setAlwaysOnTop(true, 'screen-saver');
        win.show();
        win.focus();
      }
    }
    const startScanner = scannerRecovery({
      spawn: () =>
        spawn(
          path.join(process.resourcesPath, 'scanner', 'scanner.exe'),
          replay ? ['--tooltip-file', replay.slice(15)] : [],
          {
            windowsHide: true,
            stdio: ['pipe', 'pipe', 'ignore'],
            env: {
              ...process.env,
              OATH_MARKET_LEAGUE: league.marketLeague?.trade ? league.marketLeague.id : 'offline',
            },
          },
        ),
      connect(child, live) {
        worker = child;
        captureKey();
        configureHud();
        readline.createInterface({ input: child.stdout }).on('line', (line) => {
          if (live()) scannerLine(line);
        });
      },
      disconnect() {
        worker = undefined;
        captureHandoff.cancel();
        if (awaitingScan) {
          awaitingScan = false;
          send({
            kind: 'status',
            message: 'Проверка прервалась. Модуль распознавания перезапускается.',
          });
        }
        if (activeGameSearch) finishNativeGameSearch(activeGameSearch.requestId, 'unavailable');
      },
      failed: (error) =>
        failed(
          error
            ? 'Не запустился модуль распознавания: ' + error.message
            : 'Модуль распознавания снова остановился. Перезапусти оверлей.',
        ),
      stopping: () => app.isQuitting || win.isDestroyed(),
    });
    if (testMode) {
      // Keep package/replay runs deterministic: any child failure must remain visible.
      startScanner(false);
    } else {
      startScanner();
    }
    const handleLaunch = (args) => {
      const market = args
        .map((arg) =>
          /^oathtools:\/\/market\/([a-z0-9_]{1,160})\/(?:unique\/([a-z0-9_]{1,160})|(base))\/?$/i.exec(
            arg,
          ),
        )
        .find(Boolean);
      if (market) {
        openSection('market', [
          market[1].toLowerCase(),
          (market[2] || '').toLowerCase(),
          market[2] ? 'Unique' : 'Normal',
        ]);
        return;
      }
      const match = args
        .map((arg) => /^oathtools:\/\/build\/([a-z0-9-]+)\/([a-f0-9]{16})\/?$/i.exec(arg))
        .find(Boolean);
      if (match && match[1] === league.id) openSection('ladder', { hero: match[2].toLowerCase() });
      else if (!testMode) openSection('home');
      else showOverlay();
    };
    if (app.isPackaged && !testMode) app.setAsDefaultProtocolClient('oathtools');
    dispatchLaunch = handleLaunch;
    const initialLaunch = pendingBuildLink || process.argv;
    if (!testMode || hasBuildLink(initialLaunch)) handleLaunch(initialLaunch);
    win.on('closed', () => app.quit());
  });
  let installOnQuit;
  function requestUpdateInstall(install) {
    installOnQuit = install;
    app.quit();
  }
  app.on('before-quit', (event) => {
    app.isQuitting = true;
    if (!worker?.pid || worker.exitCode !== null || worker.signalCode !== null) return;
    event.preventDefault();
    if (workerStopping) return;
    workerStopping = true;
    const scanner = worker;
    const timeout = setTimeout(() => scanner.kill(), 4000);
    scanner.once('exit', () => {
      clearTimeout(timeout);
      setImmediate(() => app.quit());
    });
    scanner.stdin.end();
  });
  let workerStopping = false;
  app.once('will-quit', () => installOnQuit?.());
}
