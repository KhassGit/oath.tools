const fs = require('node:fs');
const path = require('node:path');

const INSTALLER_CHOICE_FILE = 'installer-data-sharing-v1.txt';

function loadUsageSettings(userData, localAppData) {
  const file = path.join(userData, 'usage.json');
  const marker = localAppData && path.join(localAppData, 'oath.tools', INSTALLER_CHOICE_FILE);
  let state;
  let fresh = false;
  try {
    state = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    fresh = error.code === 'ENOENT';
  }

  if (!state || typeof state !== 'object' || Array.isArray(state)) {
    state = { enabled: false };
  }
  let choice;
  if (marker) {
    try {
      choice = fs.readFileSync(marker, 'utf8');
    } catch {
      // No successful interactive installation decision is available.
    }
  }

  if (!(state.telemetryRevision >= 3)) {
    state.enabled =
      state.enabled === true &&
      (state.telemetryRevision === 2 || (state.sharePersona === true && state.shareHero !== false));
    if (fresh && choice === '1') state.enabled = true;
    state.telemetryRevision = 3;
    delete state.sharePersona;
    delete state.shareHero;
    fs.writeFileSync(file + '.tmp', JSON.stringify(state));
    fs.renameSync(file + '.tmp', file);
  }
  if (choice !== undefined) {
    try {
      fs.rmSync(marker, { force: true });
    } catch {
      // A stale marker cannot override the saved app choice.
    }
  }
  return state;
}

module.exports = { INSTALLER_CHOICE_FILE, loadUsageSettings };
