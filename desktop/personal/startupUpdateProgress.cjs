const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const labels = {
  ru: [
    'Обновление oath.tools',
    'Скачиваем новую версию',
    'После установки тулза откроется сама.',
    'Устанавливаем обновление',
  ],
  en: [
    'Updating oath.tools',
    'Downloading the new version',
    'oath.tools will reopen after installing.',
    'Installing the update',
  ],
  zh: [
    '正在更新 oath.tools',
    '正在下载新版本',
    '安装后 oath.tools 将自动重新打开。',
    '正在安装更新',
  ],
  ko: [
    'oath.tools 업데이트',
    '새 버전 다운로드 중',
    '설치가 끝나면 oath.tools가 다시 열립니다.',
    '업데이트 설치 중',
  ],
};

const WIDTH = 418;
const HEIGHT = 172;

function updateView({ version, percent, installing }) {
  return {
    version: /^\d+\.\d+\.\d+$/.test(version) ? 'v' + version : '',
    percent:
      !installing && Number.isFinite(percent)
        ? Math.min(100, Math.max(0, Math.floor(percent)))
        : null,
    installing: Boolean(installing),
  };
}

function progressHtml(language, state) {
  const view = updateView(state);
  const [title, downloading, detail, installing] = labels[language] || labels.en;
  const status = view.installing ? installing : downloading;
  return `<!doctype html>
<html lang="${Object.hasOwn(labels, language) ? language : 'en'}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<style>
  :root{color-scheme:dark;font:14px "Segoe UI",system-ui,sans-serif}
  *,*::before,*::after{box-sizing:border-box}
  html,body{height:100%;margin:0;overflow:hidden;background:transparent}
  .card{height:100%;padding:17px 22px 18px;overflow:hidden;border:1px solid #39505a;
    border-radius:17px;background:radial-gradient(ellipse at 0 0,#223844,transparent 62%),#14212a;
    color:#e4edf2}
  header,.progress{display:flex;align-items:center;justify-content:space-between;gap:12px}
  .brand{display:flex;align-items:center;gap:8px;font-weight:650;letter-spacing:.02em;color:#d0dde4}
  .diamond{width:9px;height:9px;border:2px solid #f1c778;transform:rotate(45deg);border-radius:1px}
  #version{font-size:12px;color:#ffe1a3;background:#322d25;border:1px solid #5e5038;border-radius:20px;padding:3px 9px}
  #version:empty{visibility:hidden}
  h1{margin:12px 0 4px;font-size:21px;font-weight:650;line-height:1.16;letter-spacing:-.02em}
  p{margin:0;color:#a8beca;font-size:13px;line-height:1.3}
  .progress{height:20px;margin-top:12px}
  #track{flex:1;background:#0a141b;border:1px solid #344b55;height:9px;border-radius:20px;overflow:hidden}
  #fill{width:var(--progress,0%);height:100%;border-radius:inherit;background:linear-gradient(90deg,#61baac,#b2edcd);
    transition:width 160ms ease-out}
  #track.indeterminate #fill{width:34%;animation:waiting 1.4s ease-in-out infinite alternate}
  #amount{min-width:40px;text-align:right;font-size:13px;font-variant-numeric:tabular-nums;font-weight:650;color:#a9e3ce}
  @keyframes waiting{from{transform:translateX(-22%)}to{transform:translateX(215%)}}
  @media (prefers-reduced-motion:reduce){#fill{transition:none}#track.indeterminate #fill{animation:none}}
</style></head>
<body><main class="card" aria-label="${title}">
<header><span class="brand"><i class="diamond" aria-hidden="true"></i>oath.tools</span><span id="version">${view.version}</span></header>
<h1 id="status" role="status">${status}</h1><p>${detail}</p>
<div class="progress"><div id="track" role="progressbar" aria-labelledby="status" aria-valuemin="0" aria-valuemax="100"
class="${view.percent === null ? 'indeterminate' : ''}"${view.percent === null ? '' : ' aria-valuenow="' + view.percent + '"'}><div id="fill" style="--progress:${view.percent ?? 0}%"></div></div>
<span id="amount" aria-hidden="true">${view.percent === null ? '…' : view.percent + '%'}</span></div>
</main></body></html>`;
}

function startupProgress(app, BrowserWindow, icon) {
  let window;
  let language;
  let ready = false;
  let current;
  let painted;
  const keepAppOpen = () => {};

  function paint() {
    if (!window || window.isDestroyed() || !ready || !current) return;
    const { percent, version, installing } = current;
    const [, downloading, , installingText] = labels[language] || labels.en;
    const status = installing ? installingText : downloading;
    const view = JSON.stringify({ status, version, percent });
    if (view === painted) return;
    painted = view;
    window.webContents
      .executeJavaScript(
        `((view) => {
      const byId = (id) => document.getElementById(id);
      if (byId('status').textContent !== view.status) byId('status').textContent = view.status;
      byId('version').textContent = view.version;
      byId('amount').textContent = view.percent === null ? '…' : view.percent + '%';
      const track = byId('track');
      track.classList.toggle('indeterminate', view.percent === null);
      if (view.percent === null) track.removeAttribute('aria-valuenow');
      else track.setAttribute('aria-valuenow', view.percent);
      byId('fill').style.setProperty('--progress', (view.percent ?? 0) + '%');
    })(${view})`,
      )
      .catch(() => {});
  }

  function show(state) {
    current = updateView(state);
    if (!window) {
      try {
        language = readFileSync(join(app.getPath('userData'), 'language.txt'), 'utf8').trim();
      } catch {
        /* Fall back to the system language. */
      }
      language = Object.hasOwn(labels, language) ? language : app.getLocale?.().slice(0, 2);
    }
    const [title, , , installingText] = labels[language] || labels.en;
    if (!window) {
      // The progress window is the only window until the real app is opened.
      app.on('window-all-closed', keepAppOpen);
      const created = new BrowserWindow({
        width: WIDTH,
        height: HEIGHT,
        useContentSize: true,
        frame: false,
        transparent: true,
        backgroundColor: '#00000000',
        autoHideMenuBar: true,
        show: false,
        resizable: false,
        minimizable: false,
        maximizable: false,
        closable: false,
        title,
        icon,
        webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
      });
      window = created;
      created.setMenu(null);
      created.on('page-title-updated', (event) => event.preventDefault());
      created.once('ready-to-show', () => {
        if (window === created && !created.isDestroyed()) created.showInactive();
      });
      created
        .loadURL(
          'data:text/html;charset=utf-8,' + encodeURIComponent(progressHtml(language, state)),
        )
        .then(() => {
          if (window !== created || created.isDestroyed()) return;
          ready = true;
          paint();
        })
        .catch(() => {});
    }
    window.setTitle(
      (current.installing ? installingText : title) +
        (current.version ? ' · ' + current.version : ''),
    );
    window.setProgressBar(current.percent === null ? 2 : current.percent / 100, {
      mode: current.percent === null ? 'indeterminate' : 'normal',
    });
    paint();
  }

  async function close() {
    if (window && !window.isDestroyed()) window.destroy();
    window = undefined;
    ready = false;
    current = painted = undefined;
    await new Promise((resolve) => setImmediate(resolve));
    app.removeListener('window-all-closed', keepAppOpen);
  }
  return {
    show: (state) => {
      try {
        show(state);
      } catch {
        /* Startup continues with no status window. */
      }
    },
    close,
  };
}
module.exports = { startupProgress, progressHtml, WIDTH, HEIGHT };
