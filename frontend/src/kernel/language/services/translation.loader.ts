import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Translation, TranslocoLoader } from '@jsverse/transloco';

@Injectable({ providedIn: 'root' })
export class TranslationLoader implements TranslocoLoader {
  private readonly http = inject(HttpClient);

  getTranslation(languageOrScopedLanguage: string) {
    return this.http.get<Translation>(`/assets/i18n/${languageOrScopedLanguage}.json`);
  }
}
