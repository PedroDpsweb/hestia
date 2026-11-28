import { Routes } from '@angular/router';

export const appRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('@layout/shell/shell').then((module) => module.Shell),
  },
  { path: '**', redirectTo: '' },
];
