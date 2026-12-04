import { inject } from '@angular/core';
import { CanActivateFn, RedirectCommand, Router } from '@angular/router';
import { Store } from '@ngxs/store';
import { AuthQuery } from '../store/auth.query';
import { ClearAuthReturnPath } from '../store/auth.actions';

export const oauthReturnGuard: CanActivateFn = () => {
  const store = inject(Store);
  const path = store.selectSnapshot(AuthQuery.returnPath);
  if (!path) return true;

  store.dispatch(new ClearAuthReturnPath());
  return new RedirectCommand(inject(Router).parseUrl(path), { replaceUrl: true });
};
