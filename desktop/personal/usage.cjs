const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { observeActivity, retainedActivityDays } = require('./usageActivity.cjs');
async function firstRunTelemetry(app, dialog) {
  const directory = app.getPath('userData');
  const file = path.join(directory, 'usage.json');
  let previous = {};
  try {
    previous = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') return;
  }
  if (previous.telemetryRevision >= 3) return;
  if (
    previous.enabled === true &&
    (previous.telemetryRevision === 2 ||
      (previous.sharePersona === true && previous.shareHero !== false))
  )
    return;
  if (previous.enabled === false && previous.telemetryRevision !== 2) return;
  const ru = app.getLocale().startsWith('ru');
  const label = ru ? 'Телеметрия' : 'Telemetry';
  const { response, checkboxChecked } = await dialog.showMessageBox({
    type: 'info',
    title: 'oath.tools',
    message: label,
    detail: ru
      ? 'Разработчику отправляются ID установки, версия, использование разделов, результаты проверок и текст нераспознанных предметов, ник Steam, имя и билд персонажа, история фарма и диагностика HUD. Выбор можно изменить в настройках.'
      : 'Shares your installation ID, version, feature use, scan results and unrecognized item text, Steam display name, character name and build, farm history and HUD diagnostics with the developer. You can change this in Settings.',
    checkboxLabel: label,
    checkboxChecked: true,
    buttons: ru
      ? ['Продолжить', 'Продолжить без телеметрии']
      : ['Continue', 'Continue without telemetry'],
    defaultId: 0,
    cancelId: 1,
  });
  const enabled = response === 0 && checkboxChecked;
  fs.writeFileSync(file + '.tmp', JSON.stringify({ ...previous, enabled, telemetryRevision: 3 }));
  fs.renameSync(file + '.tmp', file);
}
function startUsage(
  app,
  ipcMain,
  testMode,
  readFarm,
  readHero,
  readHud,
  readUpdate,
  readHistory,
  selection,
) {
  const file = path.join(app.getPath('userData'), 'usage.json');
  let state = { enabled: false, telemetryRevision: 2 };
  try {
    state = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') state = { enabled: false };
  }
  const save = () => {
    fs.writeFileSync(file + '.tmp', JSON.stringify(state));
    fs.renameSync(file + '.tmp', file);
  };
  if (!(state.telemetryRevision >= 3)) {
    state.telemetryRevision = 3;
    delete state.sharePersona;
    delete state.shareHero;
    save();
  }
  if (Array.isArray(state.failures) && state.failures.some((entry) => entry?.text)) {
    for (const entry of state.failures) if (entry?.text) entry.text = '';
    try {
      save();
    } catch {
      // The upload payload below also excludes text from legacy queues.
    }
  }
  let controller, versionController, historyController, queuedHistory;
  const pendingFile = path.join(app.getPath('userData'), 'rift-upload.pending');
  let newerVisitPending = false;
  if (state.enabled && state.id) {
    try {
      const job = require('node:v8').deserialize(fs.readFileSync(pendingFile));
      if (
        job.installation === state.id &&
        job.revision === state.historyRevision &&
        !state.historyHash
      ) {
        queuedHistory = job;
        newerVisitPending = true;
      }
    } catch {
      // A missing or unreadable pending snapshot can be rebuilt from the local history.
    }
  }
  const historyStatus = () => state.historyReports?.[selection?.league || 'legacy'] || {};
  ipcMain.handle('history-sync-status', () => {
    const report = historyStatus();
    return {
      acceptedAt: report.acceptedAt,
      oversized: !!report.rejectedHash && (report.rejectedStatus ?? 413) === 413,
    };
  });
  ipcMain.handle('usage-setting', (_, enabled) => {
    if (typeof enabled === 'boolean') {
      state.enabled = enabled;
      if (!enabled) {
        controller?.abort();
        versionController?.abort();
        historyController?.abort();
        queuedHistory = undefined;
        delete state.scans;
        delete state.failures;
        delete state.views;
        delete state.activityDays;
      }
      save();
      if (!enabled) {
        fs.rmSync(pendingFile, { force: true });
        fs.rmSync(pendingFile + '.tmp', { force: true });
      }
    }
    return state.enabled === true;
  });
  const url = require('./usage-endpoint.json').url;
  if (testMode || !app.isPackaged || !url || !url.startsWith('https://')) return () => {};
  function active(at = Date.now()) {
    if (!state.enabled) return;
    const days = observeActivity(state.activityDays, at, Date.now());
    if (!days) return;
    state.activityDays = days;
    try {
      save();
    } catch {
      /* Optional statistics. */
    }
  }
  ipcMain.on('usage-action', () => active());
  let lastVersionReceipt = 0;
  async function confirmVersion() {
    if (!state.enabled || versionController || Date.now() - lastVersionReceipt < 3600000) return;
    versionController = new AbortController();
    const timeout = setTimeout(() => versionController?.abort(), 10000);
    try {
      if (!state.id) {
        state.id = randomUUID();
        save();
      }
      const receipt = await fetch(new URL('/client-version', url), {
        method: 'POST',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: state.id, version: app.getVersion(), ...selection }),
        signal: versionController.signal,
      });
      if (receipt.ok) lastVersionReceipt = Date.now();
    } catch {
      // Retry independently of the farm and scan reports.
    } finally {
      clearTimeout(timeout);
      versionController = undefined;
    }
  }
  void confirmVersion();
  setInterval(confirmVersion, 300000).unref();
  ipcMain.handle('send-hud-log', async (_, sample) => {
    if (!state.enabled) return false;
    if (
      !Array.isArray(sample) ||
      !sample.length ||
      sample.length > 80 ||
      sample.some((x) => typeof x !== 'string' || x.length > 180)
    )
      return false;
    state.id ||= randomUUID();
    save();
    const response = await fetch(url, {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: state.id, version: app.getVersion(), sample }),
      signal: AbortSignal.timeout(15000),
    });
    return response.ok;
  });
  const sections = [
    'home',
    'market',
    'ladder',
    'guides',
    'hud',
    'item-detail',
    'favorites',
    'fav-add',
    'fav-open',
    'fav-remove',
  ];
  ipcMain.on('usage-view', (_, section) => {
    if (!state.enabled || !sections.includes(section)) return;
    const today = Math.floor(Date.now() / 86400000);
    state.views ??= {};
    for (const key of Object.keys(state.views)) if (+key < today - 6) delete state.views[key];
    const views = (state.views[today] ??= {});
    views[section] = Math.min(100000, (views[section] || 0) + 1);
    try {
      save();
    } catch {
      /* Optional statistics. */
    }
  });
  function buckets() {
    const today = Math.floor(Date.now() / 86400000);
    state.scans ??= {};
    for (const key of Object.keys(state.scans))
      if (Number(key) < today - 6 || Number(key) > today) delete state.scans[key];
    return state.scans;
  }
  async function sendHistory() {
    if (!state.enabled || historyController || !state.id) return;
    historyController = new AbortController();

    try {
      if (!queuedHistory) {
        const history = readHistory?.();
        // Visits are available before the market has supplied its first quote.
        if (!history) return;
        const data = Buffer.from(JSON.stringify(history));
        const hash = require('node:crypto').createHash('sha256').update(data).digest('hex');
        const report = historyStatus();
        if (state.historyRevision && state.historyHash === hash) return;
        if (report.rejectedHash === hash && Date.now() - report.rejectedAt < 86400000) return;
        const parts = [];
        for await (const part of require('./historyParts.cjs').historyParts(data)) parts.push(part);
        if (!state.enabled || historyController.signal.aborted) return;
        state.historyRevision = (state.historyRevision || 0) + 1;
        delete state.historyHash;
        save();
        const job = {
          installation: state.id,
          selection,
          parts,
          hash,
          hero: history.hero,
          next: 0,
          revision: state.historyRevision,
        };
        if (parts.length <= 32) {
          try {
            fs.writeFileSync(pendingFile + '.tmp', require('node:v8').serialize(job));
            fs.renameSync(pendingFile + '.tmp', pendingFile);
          } catch {
            // Keep the live upload working when the retry file cannot be saved.
          }
        }
        queuedHistory = job;
      }
      const job = queuedHistory;
      const { parts, hash } = job;
      const league = job.selection?.league || 'legacy';
      const report = state.historyReports?.[league] || {};
      const post = (body, extra) =>
        fetch(new URL('/rift-history', url), {
          method: 'POST',
          redirect: 'error',
          headers: {
            'Content-Type': 'application/octet-stream',
            'X-Installation': state.id,
            'X-History-Revision': String(job.revision),
            ...extra,
          },
          body,
          signal: AbortSignal.any([historyController.signal, AbortSignal.timeout(30000)]),
        });
      let receipt;
      if (parts.length === 1) receipt = await post(parts[0], {});
      else if (parts.length > 32) receipt = { ok: false, status: 413 };
      else {
        const headers = {
          ...(job.hero ? { 'X-History-Hero': encodeURIComponent(job.hero) } : {}),
          'X-History-League': job.selection.league,
          'X-History-Selected-At': String(job.selection.selectedAt),
        };
        while (job.next < parts.length) {
          receipt = await post(parts[job.next], { ...headers, 'X-History-Part': String(job.next) });
          if (receipt.status !== 202) break;
          job.next++;
        }
        if (job.next === parts.length) {
          receipt = await post(Buffer.from('1'), {
            ...headers,
            'X-History-Complete': String(parts.length),
          });
          if (receipt.status === 409) job.next = 0;
        } else if (receipt.ok) return;
      }
      if (!state.enabled || (!receipt.ok && ![400, 413, 422].includes(receipt.status))) return;
      queuedHistory = undefined;
      state.historyReports ||= {};
      if (receipt.ok) {
        state.historyHash = hash;
        state.historyReports[league] = { acceptedAt: Date.now() };
      } else {
        state.historyReports[league] = {
          ...report,
          rejectedAt: Date.now(),
          rejectedHash: hash,
          rejectedStatus: receipt.status,
        };
      }
      save();
      fs.rmSync(pendingFile, { force: true });
    } catch {
      // Retry the history independently of scan and farm reports.
    } finally {
      historyController = undefined;
      if (newerVisitPending && !queuedHistory) {
        newerVisitPending = false;
        await sendHistory();
      }
    }
  }
  app.on('rift-visit-recorded', (observedAt) => {
    if (!state.enabled) return;
    const now = Date.now();
    if (Number.isSafeInteger(observedAt) && observedAt >= now - 120000 && observedAt <= now)
      active(observedAt);
    if (historyController || queuedHistory) newerVisitPending = true;
    return sendHistory();
  });
  setTimeout(sendHistory, 20000).unref();
  setInterval(sendHistory, 300000).unref();
  async function send() {
    const day = new Date().toISOString().slice(0, 10);
    if (!state.enabled || controller) return;
    controller = new AbortController();
    const timeout = setTimeout(() => controller?.abort(), 15000);
    try {
      if (!state.id) {
        state.id = randomUUID();
        save();
      }
      const [farm, hero, hud, update] = await Promise.all(
        [readFarm, readHero, readHud, readUpdate].map((read) =>
          Promise.resolve()
            .then(read)
            .catch(() => undefined),
        ),
      );
      if (!state.enabled || controller.signal.aborted) return;
      if (state.failures)
        state.failures = state.failures.filter((x) => x.at > Date.now() - 7 * 86400000);
      const pending = state.failures?.[0];
      async function sendPendingFailure() {
        if (!pending || !state.enabled || controller.signal.aborted) return;
        const receipt = await fetch(url, {
          method: 'POST',
          redirect: 'error',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: state.id,
            version: pending.version,
            scanFailure: { ...pending, text: '' },
          }),
          signal: controller.signal,
        });
        if (receipt.ok && state.failures?.[0]?.key === pending.key) {
          state.failures.shift();
          save();
        }
      }
      async function sendProfile() {
        const activity = retainedActivityDays(state.activityDays, Date.now());
        const response = await fetch(url, {
          method: 'POST',
          redirect: 'error',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: state.id,
            version: app.getVersion(),
            scans: buckets(),
            views: state.views || {},
            ...(Object.keys(activity).length ? { activityDays: activity } : {}),
            hero,
            farm,
            hud,
            update,
          }),
          signal: controller.signal,
        });
        if (response.ok) {
          state.lastDay = day;
          save();
        }
      }
      await Promise.allSettled([sendProfile(), sendPendingFailure()]);
    } catch {
      /* Retry on the next timer tick. */
    } finally {
      clearTimeout(timeout);
      controller = undefined;
    }
  }
  setTimeout(send, 20000).unref();
  setInterval(send, 300000).unref();
  return (success, data) => {
    if (!state.enabled) return;
    active();
    const day = Math.floor(Date.now() / 86400000);
    if (!success) {
      const reason = ['focus', 'format', 'copy'].includes(data?.reason) ? data.reason : 'unknown';
      state.failures ??= [];
      if (!state.failures.some((x) => x.reason === reason && x.version === app.getVersion())) {
        state.failures.push({
          key: randomUUID(),
          at: Date.now(),
          version: app.getVersion(),
          reason,
          text: '',
        });
        state.failures = state.failures.slice(-32);
      }
    }
    const counts = (buckets()[day] ??= [0, 0]);
    const index = success ? 0 : 1;
    counts[index] = Math.min(100000, counts[index] + 1);
    try {
      save();
    } catch {
      /* Statistics must not interrupt a price check. */
    }
  };
}
module.exports = { startUsage, firstRunTelemetry };
