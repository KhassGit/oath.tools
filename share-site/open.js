'use strict';

function appLink(fragment) {
  if (typeof fragment !== 'string' || fragment.length > 3072) return null;
  try {
    const raw = decodeURIComponent(fragment.slice(1));
    if (
      raw.length > 1024 ||
      !/^oathtools:\/\/view\/(?:home|guides|market|ladder|search)(?:\?[a-zA-Z0-9_%.=&:-]+)?$/.test(raw)
    )
      return null;
    return raw;
  } catch {
    return null;
  }
}

if (typeof module !== 'undefined') module.exports = { appLink };

if (typeof document !== 'undefined') {
  const ui = {
    ru: [
      'Открыть страницу',
      'Ссылка откроет публичную страницу в oath.tools для Windows.',
      'Открыть в oath.tools',
      'В ссылке нет адреса страницы oath.tools.',
      'Скачать oath.tools для Windows',
    ],
    zh: [
      '打开分享的页面',
      '此链接会在 Windows 版 oath.tools 中打开公开页面。',
      '在 oath.tools 中打开',
      '此链接没有有效的 oath.tools 页面地址。',
      '下载 Windows 版 oath.tools',
    ],
    ko: [
      '공유 페이지 열기',
      '이 링크는 Windows용 oath.tools에서 공개 페이지를 엽니다.',
      'oath.tools에서 열기',
      '올바른 oath.tools 페이지 주소가 없습니다.',
      'Windows용 oath.tools 다운로드',
    ],
  };
  const locale = navigator.language.toLowerCase().split('-')[0];
  const localized = Object.hasOwn(ui, locale) ? ui[locale] : null;
  if (localized) {
    document.documentElement.lang = locale;
    for (const [i, id] of ['heading', 'description', 'open', 'unavailable', 'download'].entries())
      document.getElementById(id).textContent = localized[i];
  }

  const target = appLink(window.location.hash);
  if (target) {
    const link = document.getElementById('open');
    link.href = target;
    link.hidden = false;
    document.getElementById('unavailable').hidden = true;
  }
}
