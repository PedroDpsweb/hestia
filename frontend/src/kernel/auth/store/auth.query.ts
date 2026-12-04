import { createSelector } from '@ngxs/store';
import { SignedInUser } from '../models/signed-in-user.model';
import { AuthStore } from './auth.store';
import { AuthStateModel } from './auth.state';

export class AuthQuery {
  static readonly user = createSelector([AuthStore], (state: AuthStateModel) => state.user);

  static readonly returnPath = createSelector(
    [AuthStore],
    (state: AuthStateModel) => state.returnPath,
  );

  static readonly isLoading = createSelector(
    [AuthStore],
    (state: AuthStateModel) => state.isLoading,
  );

  static readonly error = createSelector([AuthStore], (state: AuthStateModel) => state.error);

  static readonly isSignedIn = createSelector(
    [AuthQuery.user],
    (user: SignedInUser | null) => user !== null,
  );
}
