import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { Store } from '@ngxs/store';
import { SignInAsNavi, SignInWithGoogle } from '@kernel/auth/store/auth.actions';
import { AuthQuery } from '@kernel/auth/store/auth.query';
import { NAVI_SIGN_IN_ERROR } from '@kernel/auth/store/auth.state';

@Component({
  selector: 'app-sign-in',
  imports: [MatButtonModule, TranslocoPipe],
  templateUrl: './sign-in.html',
  styleUrl: './sign-in.scss',
})
export class SignIn {
  private readonly store = inject(Store);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly naviTrial = this.route.snapshot.queryParamMap.get('trial') === 'navi';
  readonly isSignedIn = this.store.selectSignal(AuthQuery.isSignedIn);
  readonly naviSignInError = NAVI_SIGN_IN_ERROR;

  readonly isAuthLoading = this.store.selectSignal(AuthQuery.isLoading);
  readonly authError = this.store.selectSignal(AuthQuery.error);

  signInAsNavi(event: SubmitEvent, input: HTMLInputElement): void {
    event.preventDefault();
    if (!this.naviTrial || this.isAuthLoading() || this.isSignedIn() || !input.value) return;

    const action = new SignInAsNavi(input.value);
    input.value = '';
    this.store.dispatch(action).subscribe(() => {
      if (this.isSignedIn()) void this.router.navigateByUrl('/dwellings', { replaceUrl: true });
    });
  }

  signIn(): void {
    const destinations = this.route.snapshot.queryParamMap.getAll('returnTo');
    this.store.dispatch(new SignInWithGoogle(destinations.length === 1 ? destinations[0] : null));
  }
}
