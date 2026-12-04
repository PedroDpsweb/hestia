import { Routes } from '@angular/router';
import { provideStates } from '@ngxs/store';
import { Home } from './home';
import { HomeStore } from './store/home.store';

export const homeRoutes: Routes = [
  { path: '', pathMatch: 'full', component: Home, providers: [provideStates([HomeStore])] },
];
