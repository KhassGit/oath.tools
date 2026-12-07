const supportedLanguages = ['en', 'ru', 'zh', 'ko'];

function systemLanguage(locale) {
  const language = String(locale || '')
    .toLowerCase()
    .split(/[-_]/, 1)[0];
  return supportedLanguages.includes(language) ? language : 'en';
}

function resolveUiLanguage(saved, system) {
  return supportedLanguages.includes(saved) ? saved : systemLanguage(system);
}

module.exports = { supportedLanguages, resolveUiLanguage };
