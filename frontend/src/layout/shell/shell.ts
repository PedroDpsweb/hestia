import { Component, effect, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleChange, MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatToolbarModule } from '@angular/material/toolbar';
import { TranslocoPipe } from '@jsverse/transloco';
import { Store } from '@ngxs/store';
import { SignOut } from '@kernel/auth/store/auth.actions';
import { AuthQuery } from '@kernel/auth/store/auth.query';
import { SUPPORTED_LANGUAGES } from '@kernel/language/constants/language.constants';
import { Language } from '@kernel/language/models/language.model';
import { ChangeLanguage } from '@kernel/language/store/language.actions';
import { LanguageQuery } from '@kernel/language/store/language.query';

@Component({
  selector: 'app-shell',
  imports: [
    MatToolbarModule,
    MatButtonModule,
    MatButtonToggleModule,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    TranslocoPipe,
  ],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell {
  private readonly store = inject(Store);
  private readonly router = inject(Router);

  readonly supportedLanguages = SUPPORTED_LANGUAGES;
  readonly navigationItems = [
    { route: '/dwellings', label: 'shell.navigation.dwelling' },
    { route: '/documents', label: 'shell.navigation.documents' },
  ];
  readonly activeLanguage = this.store.selectSignal(LanguageQuery.activeLanguage);
  readonly user = this.store.selectSignal(AuthQuery.user);
  readonly isAuthLoading = this.store.selectSignal(AuthQuery.isLoading);
  readonly authError = this.store.selectSignal(AuthQuery.error);

  constructor() {
    effect(() => {
      if (this.user() === null) {
        void this.router.navigateByUrl('/sign-in');
      }
    });
  }

  changeLanguage(change: MatButtonToggleChange): void {
    this.store.dispatch(new ChangeLanguage(change.value as Language));
  }

  signOut(): void {
    this.store.dispatch(new SignOut());
  }
}
