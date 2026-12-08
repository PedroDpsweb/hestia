import { Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';
import { provideStates } from '@ngxs/store';
import { Economy } from './economy';
import { EconomyService } from './economy.service';
import { EconomyStore } from './economy.store';

export const economyRoutes: Routes = [
  {
    path: '',
    providers: [provideTranslocoScope('economy'), provideStates([EconomyStore]), EconomyService],
    children: [
      { path: '', pathMatch: 'full', component: Economy },
      { path: 'dwellings', pathMatch: 'full', component: Economy },
      { path: 'dwellings/:dwellingId', component: Economy },
      { path: 'dwellings/:dwellingId/expenses/:groupId', component: Economy },
    ],
  },
];
