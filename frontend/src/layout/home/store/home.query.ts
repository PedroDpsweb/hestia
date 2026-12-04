import { createSelector } from '@ngxs/store';
import { HomeStateModel } from './home.state';
import { HomeStore } from './home.store';

export class HomeQuery {
  static readonly hasDwellings = createSelector(
    [HomeStore],
    (state: HomeStateModel) => state.hasDwellings,
  );
  static readonly isLoading = createSelector(
    [HomeStore],
    (state: HomeStateModel) => state.isLoading,
  );
  static readonly error = createSelector([HomeStore], (state: HomeStateModel) => state.error);
}
