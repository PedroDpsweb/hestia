import { inject } from '@angular/core';
import { ResolveFn, Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';
import { provideStates, Store } from '@ngxs/store';
import { firstValueFrom } from 'rxjs';
import { Economy } from './economy';
import { LoadEconomy } from './economy.actions';
import { economyHistoricalTotals } from './economy.model';
import { EconomyQuery } from './economy.query';
import { EconomyService } from './economy.service';
import { EconomyStore } from './economy.store';

export const economyDataProviders = [provideStates([EconomyStore]), EconomyService];

export const economyDwellingTotals: ResolveFn<ReadonlyMap<string, number> | null> = async () => {
  const store = inject(Store);
  await firstValueFrom(store.dispatch(new LoadEconomy()), { defaultValue: undefined });
  const { groups, invoices, request } = store.selectSnapshot(EconomyQuery.page);
  return request === 'ready' ? economyHistoricalTotals(groups, invoices).byDwelling : null;
};

export const economyRoutes: Routes = [
  {
    path: '',
    providers: [provideTranslocoScope('economy'), ...economyDataProviders],
    children: [
      { path: '', pathMatch: 'full', component: Economy },
      { path: 'dwellings/:dwellingId', component: Economy },
      { path: 'dwellings/:dwellingId/expenses/:groupId', component: Economy },
    ],
  },
];
