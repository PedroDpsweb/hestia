import { Injectable, inject } from '@angular/core';
import { Action, State, StateContext } from '@ngxs/store';
import { AuthService } from '../services/auth.service';
import {
  ClearAuthReturnPath,
  RestoreSession,
  SignInWithGoogle,
  SignOut,
  UserChanged,
} from './auth.actions';
import { AuthStateModel, INITIAL_AUTH_STATE, errorMessageOf } from './auth.state';

@State<AuthStateModel>({
  name: 'auth',
  defaults: INITIAL_AUTH_STATE,
})
@Injectable()
export class AuthStore {
  private readonly authService = inject(AuthService);

  @Action(RestoreSession)
  async restoreSession({ patchState, dispatch }: StateContext<AuthStateModel>): Promise<void> {
    patchState({ isLoading: true, error: null });
    try {
      const user = await this.authService.currentUser();
      const returnPath = this.authService.consumeReturnPath();
      patchState({ user, isLoading: false, returnPath: user ? returnPath : null });
      this.authService.onUserChange((changedUser) => dispatch(new UserChanged(changedUser)));
    } catch (error) {
      patchState({ isLoading: false, error: errorMessageOf(error) });
    }
  }

  @Action(UserChanged)
  userChanged({ patchState }: StateContext<AuthStateModel>, { payload }: UserChanged): void {
    patchState(payload ? { user: payload } : { user: null, returnPath: null });
  }

  @Action(ClearAuthReturnPath)
  clearReturnPath({ patchState }: StateContext<AuthStateModel>): void {
    patchState({ returnPath: null });
  }

  @Action(SignInWithGoogle)
  async signInWithGoogle(
    { patchState }: StateContext<AuthStateModel>,
    { returnTo }: SignInWithGoogle,
  ): Promise<void> {
    patchState({ isLoading: true, error: null });
    try {
      await this.authService.signInWithGoogle(returnTo);
    } catch (error) {
      patchState({ isLoading: false, error: errorMessageOf(error) });
    }
  }

  @Action(SignOut)
  async signOut({ patchState }: StateContext<AuthStateModel>): Promise<void> {
    patchState({ isLoading: true, error: null });
    try {
      await this.authService.signOut();
      patchState({ user: null, returnPath: null, isLoading: false });
    } catch (error) {
      patchState({ isLoading: false, error: errorMessageOf(error) });
    }
  }
}
