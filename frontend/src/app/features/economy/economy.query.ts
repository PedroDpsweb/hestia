import { createSelector } from '@ngxs/store';
import { EconomyStore } from './economy.store';
import { EconomyState } from './economy.state';

export class EconomyQuery {
  static readonly page = createSelector([EconomyStore], (state: EconomyState) => state);
}
