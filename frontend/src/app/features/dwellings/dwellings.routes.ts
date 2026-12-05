import { Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';
import { provideStates } from '@ngxs/store';
import { DwellingsService } from './internal/services/dwellings.service';
import { DwellingsStore } from './internal/store/dwellings.store';
import { Dwellings } from './pages/dwellings/dwellings';

export const dwellingsRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    providers: [
      provideStates([DwellingsStore]),
      provideTranslocoScope('dwellings'),
      DwellingsService,
    ],
    component: Dwellings,
  },
  {
    path: ':dwellingId/rooms',
    loadChildren: () => import('./pages/rooms/rooms.routes').then((module) => module.roomsRoutes),
  },
];
