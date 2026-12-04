import { Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';
import { provideStates } from '@ngxs/store';
import { DwellingsService } from './internal/services/dwellings.service';
import { DwellingsStore } from './internal/store/dwellings.store';
import { Dwellings } from './pages/dwellings/dwellings';

export const dwellingsRoutes: Routes = [
  {
    path: '',
    providers: [
      provideStates([DwellingsStore]),
      provideTranslocoScope('dwellings'),
      DwellingsService,
    ],
    children: [
      { path: '', pathMatch: 'full', component: Dwellings, data: { isHome: true } },
      { path: 'dwellings', component: Dwellings },
    ],
  },
];
