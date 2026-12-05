import { Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';
import { provideStates } from '@ngxs/store';
import { Rooms } from './rooms';
import { RoomsService } from './rooms.service';
import { RoomsStore } from './rooms.store';

export const roomsRoutes: Routes = [
  {
    path: '',
    component: Rooms,
    providers: [provideStates([RoomsStore]), RoomsService, provideTranslocoScope('dwellings')],
  },
];
