import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from 'react-i18next';
import { LANGUAGES } from '@/config/constants';

const localeModules = import.meta.glob('./locales/*/*/*.json', {
  eager: true,
  import: 'default',
});

function isJsonObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function mergeObject(target, source) {
  for (const [key, value] of Object.entries(source)) {
    const current = target[key];
    if (isJsonObject(current) && isJsonObject(value)) mergeObject(current, value);
    else target[key] = value;
  }
}

const resources = {};

for (const [modulePath, moduleValue] of Object.entries(localeModules)) {
  const match = /^\.\/locales\/([^/]+)\/[^/]+\/([^/]+)\.json$/.exec(modulePath);
  if (!match) continue;

  const [, localeName, namespace] = match;
  if (!localeName || !namespace) continue;

  const resource = resources[localeName] ?? { translation: {} };
  const namespaceValue = isJsonObject(moduleValue) ? moduleValue : {};
  const currentNamespace = resource.translation[namespace];

  if (isJsonObject(currentNamespace)) mergeObject(currentNamespace, namespaceValue);
  else resource.translation[namespace] = namespaceValue;

  resources[localeName] = resource;
}

const SUPPORTED = LANGUAGES.map((language) => language.code);

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    supportedLngs: SUPPORTED,
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
    detection: { order: ['localStorage', 'navigator'], caches: ['localStorage'], lookupLocalStorage: 'app.language' },
  });

// Keep <html lang> in sync for screen readers and browser translation.
const applyLanguage = (language) => {
  document.documentElement.lang = language;
};
applyLanguage(i18n.resolvedLanguage ?? 'en');
i18n.on('languageChanged', applyLanguage);
