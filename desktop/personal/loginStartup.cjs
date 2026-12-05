const path = require('node:path').win32;

const { createHash } = require('node:crypto');

function normalizeExecutable(value) {
  const ordinary = value.replace(/^\\\\\?\\UNC\\/i, '\\\\').replace(/^\\\\\?\\(?=[A-Za-z]:\\)/, '');
  return path.normalize(ordinary);
}

function loginStartupName(executable) {
  const suffix = createHash('sha256')
    .update(normalizeExecutable(executable).toLowerCase())
    .digest('hex')
    .slice(0, 16);
  return 'oath.tools (' + suffix + ')';
}

function isLoginStartupUninstall(args) {
  return args.length === 2 && args[1] === '--remove-own-login-item';
}

function createLoginStartup(
  app,
  { platform = process.platform, testMode = false, executable = process.execPath } = {},
) {
  const available =
    platform === 'win32' &&
    app.isPackaged &&
    !testMode &&
    path.isAbsolute(executable) &&
    path.basename(executable).toLowerCase() === 'oath.tools.exe';
  const canonical = normalizeExecutable(executable);
  const name = loginStartupName(canonical);
  const options = { path: canonical, args: [] };
  const pathKey = (value) => normalizeExecutable(value).toLowerCase();

  function read() {
    const { launchItems } = app.getLoginItemSettings(options);
    if (!Array.isArray(launchItems)) throw new Error('Cannot read Windows startup items');
    return launchItems.find(
      (item) => item.scope === 'user' && item.name?.toLowerCase() === name.toLowerCase(),
    );
  }
  function matches(item) {
    return (
      typeof item?.path === 'string' &&
      pathKey(item.path) === pathKey(canonical) &&
      Array.isArray(item.args) &&
      item.args.length === 0
    );
  }
  return (desired) => {
    if (!available) return { available: false, checked: false, failed: false };
    let checked = false;
    try {
      const current = read();
      checked = matches(current) && current.enabled === true;
      if (typeof desired !== 'boolean') return { available, checked, failed: false };
      if (current && !matches(current)) return { available, checked, failed: true };
      if (desired ? !checked : current) {
        app.setLoginItemSettings({
          ...options,
          name,
          openAtLogin: desired,
          enabled: desired,
        });
      }
      const updated = read();
      checked = matches(updated) && updated.enabled === true;
      return { available, checked, failed: desired ? !checked : Boolean(updated) };
    } catch {
      return { available, checked, failed: true };
    }
  };
}

module.exports = { createLoginStartup, loginStartupName, isLoginStartupUninstall };
