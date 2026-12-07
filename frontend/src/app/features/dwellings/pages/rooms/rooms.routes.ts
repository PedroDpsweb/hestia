import { Routes } from '@angular/router';
import { provideTranslocoScope } from '@jsverse/transloco';
import { provideStates } from '@ngxs/store';
import { Rooms } from './rooms';
import { RoomsService } from './rooms.service';
import { RoomsStore } from './rooms.store';

const spaceRoute = {
  path: '',
  component: Rooms,
  providers: [provideStates([RoomsStore]), RoomsService, provideTranslocoScope('dwellings')],
};

export const roomsRoutes: Routes = [spaceRoute];
export const floorsRoutes: Routes = [{ ...spaceRoute, data: { manageFloors: true } }];
export const roomDetailRoutes: Routes = [{ ...spaceRoute, data: { roomDetail: true } }];
