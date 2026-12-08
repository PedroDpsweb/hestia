import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { Component, computed, effect, inject, signal } from '@angular/core';
import {
  IsActiveMatchOptions,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { MatToolbarModule } from '@angular/material/toolbar';
import { TranslocoPipe } from '@jsverse/transloco';
import { Store } from '@ngxs/store';
import { SignOut } from '@kernel/auth/store/auth.actions';
import { AuthQuery } from '@kernel/auth/store/auth.query';
import { SUPPORTED_LANGUAGES } from '@kernel/language/constants/language.constants';
import { Language } from '@kernel/language/models/language.model';
import { ChangeLanguage } from '@kernel/language/store/language.actions';
import { LanguageQuery } from '@kernel/language/store/language.query';

const displayModes = ['home', 'economy', 'supplies', 'automation'] as const;
type DisplayMode = (typeof displayModes)[number];

@Component({
  selector: 'app-shell',
  imports: [
    MatToolbarModule,
    MatButtonModule,
    MatMenuModule,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    TranslocoPipe,
  ],
  host: { '[attr.data-display-mode]': 'displayMode()' },
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell {
  private readonly store = inject(Store);
  private readonly router = inject(Router);

  readonly displayModes = displayModes;
  readonly displayMode = signal<DisplayMode>('home');
  readonly supportedLanguages = SUPPORTED_LANGUAGES;
  readonly exactMatch: IsActiveMatchOptions = {
    paths: 'exact',
    queryParams: 'ignored',
    matrixParams: 'ignored',
    fragment: 'ignored',
  };
  readonly sectionMatch: IsActiveMatchOptions = { ...this.exactMatch, paths: 'subset' };
  private readonly baseNavigationItems = [
    {
      route: '/',
      label: 'shell.topbar.home',
      iconPath: 'M3 11 12 3l9 8M5.5 9v11h13V9M10 20v-6h4v6',
    },
    {
      route: '/dwellings',
      label: 'shell.navigation.dwellings',
      iconPath: 'M3 21h18M5 21V9l7-5v17m0-14h7v14M8 11v1m0 4v1m8-6v1m0 4v1',
    },
    {
      route: '/documents',
      label: 'shell.navigation.documents',
      iconPath: 'M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6',
    },
  ];
  readonly navigationItems = computed(() =>
    this.baseNavigationItems.map((item) => ({
      ...item,
      route:
        this.displayMode() === 'economy' && item.route !== '/documents'
          ? '/economy' + (item.route === '/' ? '' : item.route)
          : item.route,
      isSection: item.route === '/dwellings',
    })),
  );
  readonly activeLanguage = this.store.selectSignal(LanguageQuery.activeLanguage);
  readonly user = this.store.selectSignal(AuthQuery.user);
  readonly isAuthLoading = this.store.selectSignal(AuthQuery.isLoading);
  readonly authError = this.store.selectSignal(AuthQuery.error);

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(({ urlAfterRedirects }) => {
        const mode = this.displayMode();
        if (/^\/economy(?:[/?#]|$)/.test(urlAfterRedirects)) this.displayMode.set('economy');
        else if (mode === 'economy' && !urlAfterRedirects.startsWith('/documents')) {
          this.displayMode.set('home');
        }
      });
    effect(() => {
      if (this.user() === null) {
        void this.router.navigateByUrl('/sign-in');
      }
    });
  }

  changeDisplayMode(mode: DisplayMode): void {
    const previous = this.displayMode();
    this.displayMode.set(mode);
    if (previous === mode) return;
    const url = this.router.url;
    const dwellingId = url.match(/^(?:\/economy)?\/dwellings\/([^/?#]+)/)?.[1];
    if (mode === 'economy' && !url.startsWith('/documents')) {
      const destination = dwellingId
        ? '/dwellings/' + dwellingId
        : url.startsWith('/dwellings')
          ? '/dwellings'
          : '';
      void this.router.navigateByUrl('/economy' + destination);
    } else if (previous === 'economy' && url.startsWith('/economy')) {
      const destination = dwellingId
        ? '/dwellings/' + dwellingId
        : url.startsWith('/economy/dwellings')
          ? '/dwellings'
          : '/';
      void this.router.navigateByUrl(destination);
    }
  }

  changeLanguage(language: Language): void {
    this.store.dispatch(new ChangeLanguage(language));
  }

  signOut(): void {
    this.store.dispatch(new SignOut());
  }
}
