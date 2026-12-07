import { Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';
import { provideStates } from '@ngxs/store';
import { DwellingsService } from './internal/services/dwellings.service';
import { DwellingsStore } from './internal/store/dwellings.store';
import { Dwellings } from './pages/dwellings/dwellings';

const spacesRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    component: Dwellings,
  },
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
    providers: [
      provideStates([DwellingsStore]),
      provideTranslocoScope('dwellings'),
      DwellingsService,
    ],
    children: spacesRoutes,
  },
];
