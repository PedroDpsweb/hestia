import { Routes } from '@angular/router';
import { authGuard } from '@kernel/auth/guards/auth.guard';

export const appRoutes: Routes = [
  {
    path: 'sign-in',
    loadComponent: () => import('@layout/sign-in/sign-in').then((module) => module.SignIn),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('@layout/shell/shell').then((module) => module.Shell),
  },
  { path: '**', redirectTo: '' },
];
