import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES } from '../constants/language.constants';
import { Language } from '../models/language.model';

export function isSupportedLanguage(candidate: string | null): candidate is Language {
  return SUPPORTED_LANGUAGES.some((language) => language === candidate);
}

export function resolvePreferredLanguage(
  storedLanguage: string | null,
  browserLanguages: readonly string[],
): Language {
  if (isSupportedLanguage(storedLanguage)) {
    return storedLanguage;
  }
  const browserLanguage = browserLanguages
    .map((browserTag) => browserTag.split('-')[0].toLowerCase())
    .find(isSupportedLanguage);
  return browserLanguage ?? DEFAULT_LANGUAGE;
}
