import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { SUPPORTED_LANGUAGES } from './constants/language.constants';

const TRANSLATIONS_ROOT = join(process.cwd(), 'public/assets/i18n');
const SOURCE_LANGUAGE = 'en';

function translationFolders(folder: string): string[] {
  const subfolders = readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => translationFolders(join(folder, entry.name)));
  return [folder, ...subfolders];
}

function flattenKeys(translation: object, prefix = ''): string[] {
  return Object.entries(translation).flatMap(([key, value]) =>
    typeof value === 'object' && value !== null
      ? flattenKeys(value, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  );
}

function keysOf(folder: string, language: string): string[] {
  const translation: object = JSON.parse(readFileSync(join(folder, `${language}.json`), 'utf-8'));
  return flattenKeys(translation).sort();
}

describe('translations', () => {
  for (const folder of translationFolders(TRANSLATIONS_ROOT)) {
    const scope = folder.slice(TRANSLATIONS_ROOT.length) || '/';
    for (const language of SUPPORTED_LANGUAGES.filter((other) => other !== SOURCE_LANGUAGE)) {
      it(`has the same keys in ${language} as in ${SOURCE_LANGUAGE} for scope ${scope}`, () => {
        expect(keysOf(folder, language)).toEqual(keysOf(folder, SOURCE_LANGUAGE));
      });
    }

    if (scope !== '/') {
      const scopeName = scope.split('/').filter(Boolean).at(-1);
      for (const language of SUPPORTED_LANGUAGES) {
        it(`does not repeat the scope namespace in ${language} for scope ${scope}`, () => {
          const translation: object = JSON.parse(
            readFileSync(join(folder, `${language}.json`), 'utf-8'),
          );

          expect(Object.keys(translation)).not.toContain(scopeName);
        });
      }
    }
  }
});
