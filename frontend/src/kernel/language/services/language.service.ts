import { DOCUMENT, Injectable, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { LANGUAGE_STORAGE_KEY } from '../constants/language.constants';
import { Language } from '../models/language.model';
import { resolvePreferredLanguage } from '../utils/preferred-language';

@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly transloco = inject(TranslocoService);
  private readonly document = inject(DOCUMENT);

  preferredLanguage(): Language {
    const window = this.document.defaultView;
    return resolvePreferredLanguage(
      window?.localStorage.getItem(LANGUAGE_STORAGE_KEY) ?? null,
      window?.navigator.languages ?? [],
    );
  }

  apply(language: Language): void {
    this.transloco.setActiveLang(language);
    this.document.documentElement.lang = language;
    this.document.defaultView?.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  }
}
