const installerFlag = '--updated';

const hasBuildLink = (args) => args.some((arg) => arg.startsWith('oathtools://'));

function shouldRunStartupUpdate({ args, platform, isPackaged, pendingBuildLink }) {
  // The packaged NSIS installer passes --updated only when it has just finished an update.
  const installerRelaunch = isPackaged && platform === 'win32' && args.includes(installerFlag);
  return !installerRelaunch && !pendingBuildLink && !hasBuildLink(args);
}

function appRelaunchArgs(args) {
  // Electron otherwise inherits the installer argument when switching leagues.
  return args.slice(1).filter((arg) => arg !== installerFlag);
}

module.exports = { appRelaunchArgs, hasBuildLink, shouldRunStartupUpdate };
