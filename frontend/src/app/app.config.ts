import { provideHttpClient, withFetch } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  isDevMode,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideTransloco } from '@jsverse/transloco';
import { withNgxsReduxDevtoolsPlugin } from '@ngxs/devtools-plugin';
import { withNgxsLoggerPlugin } from '@ngxs/logger-plugin';
import { withNgxsRouterPlugin } from '@ngxs/router-plugin';
import { Store, provideStore } from '@ngxs/store';
import { environment } from '@env/environment';
import { ENVIRONMENT } from '@kernel/app/environment.token';
import { RestoreSession } from '@kernel/auth/store/auth.actions';
import { AuthStore } from '@kernel/auth/store/auth.store';
import {
  DEFAULT_LANGUAGE,
  SUPPORTED_LANGUAGES,
} from '@kernel/language/constants/language.constants';
import { TranslationLoader } from '@kernel/language/services/translation.loader';
import { RestoreLanguage } from '@kernel/language/store/language.actions';
import { LanguageStore } from '@kernel/language/store/language.store';
import { appRoutes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(appRoutes, withComponentInputBinding()),
    provideHttpClient(withFetch()),
    { provide: ENVIRONMENT, useValue: environment },
    provideTransloco({
      config: {
        availableLangs: [...SUPPORTED_LANGUAGES],
        defaultLang: DEFAULT_LANGUAGE,
        fallbackLang: DEFAULT_LANGUAGE,
        missingHandler: { useFallbackTranslation: true },
        reRenderOnLangChange: true,
        prodMode: !isDevMode(),
      },
      loader: TranslationLoader,
    }),
    provideStore(
      [AuthStore, LanguageStore],
      { compatibility: { strictContentSecurityPolicy: true } },
      withNgxsRouterPlugin(),
      withNgxsLoggerPlugin({ disabled: environment.isProduction }),
      withNgxsReduxDevtoolsPlugin({ disabled: environment.isProduction }),
    ),
    provideAppInitializer(() =>
      inject(Store).dispatch([new RestoreLanguage(), new RestoreSession()]),
    ),
  ],
};
