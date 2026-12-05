const fs = require('node:fs');
const path = require('node:path');
const { appRelaunchArgs } = require('./personal/startupLaunch.cjs');
async function loadLeagueSettings(app, ipcMain, boundary) {
  const file = path.join(app.getPath('userData'), 'league-selection.json');
  let saved = {};
  try {
    saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT' && !(e instanceof SyntaxError)) throw e;
  }
  const fallback = [
    { id: 'am1-sc-trade', name: 'Alpha Online', trade: true, hardcore: false },
    { id: 'am1-hc-trade', name: 'Alpha Online', trade: true, hardcore: true },
  ];
  const cached = (saved.leagues || []).filter((row) => /^[a-z0-9-]+$/.test(row.id));
  let leagues = [...cached, ...fallback.filter((l) => !cached.some((c) => c.id === l.id))];
  try {
    const response = await fetch('https://api.playbrokenoath.com/v1/leagues.json', {
      signal: AbortSignal.timeout(4500),
    });
    if (response.ok) {
      const feed = await response.json();
      const rows = feed.leagues.filter((l) => /^[a-z0-9-]+$/.test(l.id));
      if (rows.some((league) => league.trade && !league.hardcore)) leagues = rows;
    }
  } catch {
    /* The last public listing also works offline. */
  }
  const archived = [...(saved.archived || []), ...cached].filter(
    (row) => /^[a-z0-9-]+$/.test(row.id) && !leagues.some((l) => l.id === row.id),
  );
  const past = [...new Map(archived.map((row) => [row.id, row])).values()];
  const codes = (saved.codes || []).filter((c) => /^[A-Z0-9]{6}$/.test(c));
  const options = [...leagues, ...past]
    .map((l) => {
      const mode = (l.hardcore ? 'HC ' : 'SC ') + (l.trade ? 'Trade' : 'SSF');
      const version =
        /-(\d+)$/.exec(l.season || '')?.[1] || /^am(\d+)-(?:sc|hc)-(?:trade|ssf)$/.exec(l.id)?.[1];
      return {
        id: l.id,
        name: l.name + ' · ' + mode,
        displayName: l.name + (version ? ' v' + version : '') + ' · ' + mode,
        trade: l.trade,
        start: l.starts_at,
        end: l.ends_at,
        archived: past.includes(l),
      };
    })
    .concat(
      codes.map((code) => ({ id: 'local:' + code, name: 'Private · ' + code, private: true })),
    );
  const now = Date.now();
  const active = leagues
    .filter(
      (l) =>
        l.trade && !l.hardcore && Date.parse(l.starts_at) <= now && now < Date.parse(l.ends_at),
    )
    .sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at))[0];
  const softcore =
    options.find((l) => l.id === active?.id) || options.find((l) => l.id === 'am1-sc-trade');
  const previous = options.find((l) => l.id === saved.selected);
  const manual =
    !!previous &&
    (previous.private ||
      saved.manual === true ||
      (saved.manual === undefined &&
        leagues.some((l) => l.id === previous.id && l.hardcore && now < Date.parse(l.ends_at))));
  const current = (manual && previous) ||
    softcore ||
    options[0] || { id: 'offline', name: 'Offline', trade: false };
  const marketLeague = current.private
    ? softcore
    : current.trade
      ? current
      : options.find((l) => l.trade && l.id === current.id.replace(/-ssf$/, '-trade'));
  const periods = saved.periods || [];
  const rates = saved.rates || {};
  const aliases = saved.aliases || {};
  if (current.private && !aliases[current.id])
    aliases[current.id] = require('node:crypto').randomUUID();
  if (periods.at(-1)?.id !== current.id)
    periods.push({ id: current.id, at: Date.now(), from: await boundary() });
  function save(selected, changes = {}) {
    fs.writeFileSync(
      file + '.tmp',
      JSON.stringify({
        selected,
        manual,
        codes,
        leagues,
        archived: past,
        periods,
        rates,
        aliases,
        ...changes,
      }),
    );
    fs.renameSync(file + '.tmp', file);
  }
  save(current.id);
  ipcMain.on('league-state', (event) => {
    event.returnValue = { current, marketLeague, options, rates: rates[current.id] || {} };
  });
  ipcMain.handle('league-rates', (_, values) => {
    if (!current.private) throw Error('Private league required');
    const next = { updatedAt: new Date().toISOString() };
    for (const id of ['gold', 'gloomsilver']) {
      const n = values[id];
      if (n == null) continue;
      if (!Number.isFinite(n) || n <= 0 || !Number.isFinite(1 / n)) throw Error('Invalid rate');
      next[id] = n;
    }
    const previous = rates[current.id];
    rates[current.id] = next;
    try {
      save(current.id);
    } catch (e) {
      rates[current.id] = previous;
      throw e;
    }
  });
  ipcMain.handle('league-select', async (_, id, code) => {
    if (code !== undefined) {
      if (typeof code !== 'string' || !/^[A-Z0-9]{6}$/.test(code))
        throw Error('Invalid league code');
      id = 'local:' + code;
    } else if (!options.some((l) => l.id === id)) throw Error('Unknown league');
    if (id !== current.id) {
      const period = { id, at: Date.now(), from: await boundary() };
      save(id, {
        codes: code && !codes.includes(code) ? [...codes, code] : codes,
        periods: [...periods, period],
        manual: id !== softcore?.id,
      });
      app.relaunch({ args: appRelaunchArgs(process.argv) });
      app.quit();
    }
  });
  return {
    ...current,
    marketLeague,
    periods,
    publicIds: [...leagues, ...past].map((l) => l.id),
    privateCodes: codes,
    reportId: current.private ? 'private-' + aliases[current.id] : current.id,
    rates: () => rates[current.id] || {},
  };
}
module.exports = { loadLeagueSettings };
