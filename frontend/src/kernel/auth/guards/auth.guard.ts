import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Store } from '@ngxs/store';
import { AuthQuery } from '../store/auth.query';
import { authReturnPath } from '../utils/return-path';

export const authGuard: CanActivateFn = (_route, state) => {
  const store = inject(Store);
  const router = inject(Router);

  if (store.selectSnapshot(AuthQuery.isSignedIn)) return true;

  const returnTo = authReturnPath(state.url);
  return router.createUrlTree(['/sign-in'], { queryParams: returnTo ? { returnTo } : {} });
};
