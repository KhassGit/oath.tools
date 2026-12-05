import { EventEmitter } from 'node:events';
import assert from 'node:assert/strict';
import test from 'node:test';
import ui from '../personal/startupUpdateProgress.cjs';

test('compact update card has accessible progress and localized install state', () => {
  for (const [locale, text] of [
    ['en', 'Downloading the new version'],
    ['ru', 'Скачиваем новую версию'],
    ['zh', '正在下载新版本'],
    ['ko', '새 버전 다운로드 중'],
  ]) {
    const html = ui.progressHtml(locale, { version: '1.4.241', percent: 88.9 });
    assert.ok(html.includes('lang="' + locale + '"'));
    assert.ok(html.includes(text));
    assert.match(html, /aria-valuenow="88"/);
    assert.match(html, />88%<\/span>/);
  }
  const installing = ui.progressHtml('en', { version: '1.4.241', installing: true, percent: 100 });
  assert.match(installing, /Installing the update/);
  assert.match(installing, /class="indeterminate"/);
  assert.doesNotMatch(installing, /aria-valuenow=/);
  assert.doesNotMatch(ui.progressHtml('en', { version: '<img>' }), /<img>/);
});

test('native window has no frame or menu, and paints the latest queued update', async () => {
  const app = new EventEmitter();
  app.getPath = () => '';
  app.getLocale = () => 'en-US';
  let instance, onLoad;
  class Window extends EventEmitter {
    constructor(opts) {
      super();
      this.options = opts;
      this.paints = [];
      this.webContents = {
        executeJavaScript: async (script) => this.paints.push(script),
      };
      instance = this;
    }
    loadURL() {
      return new Promise((resolve) => (onLoad = resolve));
    }
    setMenu(menu) {
      this.menu = menu;
    }
    isDestroyed() {
      return Boolean(this.destroyed);
    }
    showInactive() {
      this.shown = true;
    }
    setTitle() {}
    setProgressBar(ratio, opts) {
      this.progress = [ratio, opts.mode];
    }
    destroy() {
      this.destroyed = true;
    }
  }
  const progress = ui.startupProgress(app, Window, '');
  progress.show({ version: '1.4.241' });
  assert.equal(instance.options.frame, false);
  assert.equal(instance.options.transparent, true);
  assert.equal(instance.menu, null);
  progress.show({ version: '1.4.241', percent: 88 });
  assert.deepEqual(instance.paints, []);
  onLoad();
  await new Promise(setImmediate);
  instance.emit('ready-to-show');
  assert.equal(instance.shown, true);
  assert.match(instance.paints[0], /"percent":88/);
  assert.deepEqual(instance.progress, [0.88, 'normal']);
  progress.show({ version: '1.4.241', percent: 88.5 });
  assert.equal(instance.paints.length, 1);
  progress.show({ version: '1.4.241', installing: true });
  assert.match(instance.paints[1], /Installing the update/);
  assert.deepEqual(instance.progress, [2, 'indeterminate']);
  await progress.close();
  assert.equal(instance.destroyed, true);
  assert.equal(app.listenerCount('window-all-closed'), 0);
});
