import { resolvePreferredLanguage } from './preferred-language';

describe('resolvePreferredLanguage', () => {
  it('keeps a stored supported language over the browser languages', () => {
    expect(resolvePreferredLanguage('en', ['es-ES'])).toBe('en');
  });

  it('ignores a stored unsupported language and uses the first supported browser language', () => {
    expect(resolvePreferredLanguage('fr', ['de-DE', 'en-GB', 'es-ES'])).toBe('en');
  });

  it('falls back to Spanish when nothing matches', () => {
    expect(resolvePreferredLanguage(null, ['de-DE'])).toBe('es');
  });
});
