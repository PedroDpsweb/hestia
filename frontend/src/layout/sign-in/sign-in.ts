import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { Store } from '@ngxs/store';
import { SignInWithGoogle } from '@kernel/auth/store/auth.actions';
import { AuthQuery } from '@kernel/auth/store/auth.query';

@Component({
  selector: 'app-sign-in',
  imports: [MatButtonModule, TranslocoPipe],
  templateUrl: './sign-in.html',
  styleUrl: './sign-in.scss',
})
export class SignIn {
  private readonly store = inject(Store);

  readonly isAuthLoading = this.store.selectSignal(AuthQuery.isLoading);
  readonly authError = this.store.selectSignal(AuthQuery.error);

  signIn(): void {
    this.store.dispatch(new SignInWithGoogle());
  }
}
