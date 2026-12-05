import { createSelector } from '@ngxs/store';
import { RoomsStateModel } from './rooms.state';
import { RoomsStore } from './rooms.store';

export class RoomsQuery {
  static readonly page = createSelector([RoomsStore], (state: RoomsStateModel) => state);
}
