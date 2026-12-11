import { Routes } from '@angular/router';
import { authGuard } from '@kernel/auth/guards/auth.guard';
import { oauthReturnGuard } from '@kernel/auth/guards/oauth-return.guard';

export const appRoutes: Routes = [
  {
    path: 'sign-in',
    loadComponent: () => import('@layout/sign-in/sign-in').then((module) => module.SignIn),
  },
  {
    path: '',
    canActivate: [authGuard],
    canActivateChild: [authGuard],
    loadComponent: () => import('@layout/shell/shell').then((module) => module.Shell),
    children: [
      {
        path: '',
        pathMatch: 'full',
        canActivate: [oauthReturnGuard],
        loadChildren: () => import('@layout/home/home.routes').then((module) => module.homeRoutes),
      },
      {
        path: 'dwellings',
        loadChildren: () =>
          import('@app/features/dwellings/dwellings.routes').then(
            (module) => module.dwellingsRoutes,
          ),
      },
      {
        path: 'economy/dwellings',
        pathMatch: 'full',
        loadChildren: async () => {
          const [{ economyDwellingListRoutes }, { economyDataProviders, economyDwellingTotals }] =
            await Promise.all([
              import('@app/features/dwellings/dwellings.routes'),
              import('@app/features/economy/economy.routes'),
            ]);
          return economyDwellingListRoutes.map((route) => ({
            ...route,
            providers: [...(route.providers ?? []), ...economyDataProviders],
            resolve: { dwellingHistoricalTotals: economyDwellingTotals },
          }));
        },
      },
      {
        path: 'economy',
        loadChildren: () =>
          import('@app/features/economy/economy.routes').then((module) => module.economyRoutes),
      },
      {
        path: 'demo/navi-expenses',
        loadChildren: () =>
          import('@app/features/navi-demo/navi-demo.routes').then(
            (module) => module.naviDemoRoutes,
          ),
      },
      {
        path: 'demo/navi-economy',
        loadChildren: () =>
          import('@app/features/navi-demo/navi-import.routes').then(
            (module) => module.naviImportRoutes,
          ),
      },
      { path: 'dwelling', pathMatch: 'full', redirectTo: 'dwellings' },
      {
        path: 'documents',
        loadChildren: () =>
          import('@app/features/dwellings/pages/documents/documents.routes').then(
            (module) => module.documentsRoutes,
          ),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
