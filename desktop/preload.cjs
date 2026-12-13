const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('oath', {
  gameArtProtocol: true,
  leagueState: () => ipcRenderer.sendSync('league-state'),
  saveLeagueRates: (values) => ipcRenderer.invoke('league-rates', values),
  selectLeague: (id, code) => ipcRenderer.invoke('league-select', id, code),
  moveSearchWindow: (x, y) => ipcRenderer.send('move-search-window', x, y),
  openDestination: (route) => ipcRenderer.send('open-destination', route),
  copyBuildLink: (id, league) => ipcRenderer.invoke('copy-build-link', id, league),
  copySharedLadderLink: (route) => ipcRenderer.invoke('copy-shared-ladder-link', route),
  reloadWiki: () => ipcRenderer.send('reload-wiki'),
  wikiPatchChanged: () => ipcRenderer.invoke('wiki-patch-changed'),
  installedWikiData: () => ipcRenderer.invoke('installed-wiki-data'),
  publicWikiPassives: () => ipcRenderer.invoke('public-wiki-passives'),
  reportScan: (key) => ipcRenderer.invoke('scan-report', key),
  previewOfferSound: () => ipcRenderer.invoke('preview-offer-sound'),
  onReadyUpdate: (callback) => {
    const listener = (_, version) => callback(version);
    ipcRenderer.on('ready-update', listener);
    ipcRenderer.send('ready-update-request');
    return () => ipcRenderer.removeListener('ready-update', listener);
  },
  onOfferSound: (callback) => ipcRenderer.on('offer-sound', (_, volume) => callback(volume)),
  usageView: (section) => ipcRenderer.send('usage-view', section),
  usageAction: () => ipcRenderer.send('usage-action'),
  loginStartup: (enabled) => ipcRenderer.invoke('login-startup', enabled),
  mainWindowOnTop: (enabled) => ipcRenderer.invoke('main-window-on-top', enabled),
  historySyncStatus: () => ipcRenderer.invoke('history-sync-status'),
  usageSetting: (enabled) => ipcRenderer.invoke('usage-setting', enabled),
  onHudSettings: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('hud-settings-updated', listener);
    return () => ipcRenderer.removeListener('hud-settings-updated', listener);
  },
  hudSize: (width, height) => ipcRenderer.send('hud-size', width, height),
  resetHudStats: () => ipcRenderer.invoke('reset-hud-stats'),
  hudLogPreview: () => ipcRenderer.invoke('hud-log-preview'),
  sendHudLog: (rows) => ipcRenderer.invoke('send-hud-log', rows),
  legacyRifts: () => ipcRenderer.invoke('legacy-rifts'),
  stats: () => ipcRenderer.invoke('personal-stats'),
  setHud: (settings) => ipcRenderer.invoke('personal-hud', settings),
  listen: (callback) => {
    ipcRenderer.on('overlay-data', (_, data) => callback(data));
    ipcRenderer.send('overlay-ready');
  },
  appraise: (data) => ipcRenderer.send('appraise', data),
  builder: (code) => ipcRenderer.send('open-build', code),
  lotReady: () => ipcRenderer.send('lot-ready'),
  lotPreview: (data) => ipcRenderer.send('lot-preview', data),
  previewHeight: (serial, height) => ipcRenderer.send('lot-height', serial, height),
  listingCard: (id) => ipcRenderer.send('listing-card', id),
  lots: (data) => ipcRenderer.send('market-lots', data),
  marketItem: (selection) => ipcRenderer.send('market-item', selection),
  trend: (data) => ipcRenderer.send('market-trend', data),
  language: () => ipcRenderer.sendSync('get-language'),
  gameSearch: (data) => ipcRenderer.send('game-search', data),
  bindings: (data) => ipcRenderer.invoke('key-bindings', data),
  pick: (data) => ipcRenderer.send('pick-item', data),
  modRoom: (needed) => ipcRenderer.send('mod-room', needed),
  control: (action) => ipcRenderer.send('overlay-control', action),
});
