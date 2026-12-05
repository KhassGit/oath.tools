const path = require('node:path').win32;

const name = 'dev.khassgit.oathpricecheck';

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
  const options = { path: executable, args: [] };
  const pathKey = (value) => path.normalize(value).toLowerCase();

  function read() {
    const { launchItems } = app.getLoginItemSettings(options);
    if (!Array.isArray(launchItems)) throw new Error('Cannot read Windows startup items');
    return launchItems.find((item) => item.scope === 'user' && item.name?.toLowerCase() === name);
  }
  function matches(item) {
    return (
      typeof item?.path === 'string' &&
      pathKey(item.path) === pathKey(executable) &&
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

module.exports = { createLoginStartup };
