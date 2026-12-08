import { Route, Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';
import { provideStates } from '@ngxs/store';
import { DwellingsService } from './internal/services/dwellings.service';
import { DwellingsStore } from './internal/store/dwellings.store';
import { Dwellings } from './pages/dwellings/dwellings';

const dwellingListRoute: Route = {
  path: '',
  pathMatch: 'full',
  component: Dwellings,
};

const dwellingProviders = [
  provideStates([DwellingsStore]),
  provideTranslocoScope('dwellings'),
  DwellingsService,
];

const spacesRoutes: Routes = [
  dwellingListRoute,
  {
    path: ':dwellingId/floors',
    loadChildren: () => import('./pages/rooms/rooms.routes').then((module) => module.floorsRoutes),
  },
  {
    path: ':dwellingId/rooms',
    pathMatch: 'full',
    redirectTo: ':dwellingId',
  },
  {
    path: ':dwellingId/floors/:detailFloorId/rooms/:roomId',
    loadChildren: () =>
      import('./pages/rooms/rooms.routes').then((module) => module.roomDetailRoutes),
  },
  {
    path: ':dwellingId',
    loadChildren: () => import('./pages/rooms/rooms.routes').then((module) => module.roomsRoutes),
  },
];

export const dwellingsRoutes: Routes = [
  {
    path: '',
    providers: dwellingProviders,
    children: spacesRoutes,
  },
];

export const economyDwellingListRoutes: Routes = [
  {
    ...dwellingListRoute,
    providers: dwellingProviders,
    data: { economy: true },
  },
];
