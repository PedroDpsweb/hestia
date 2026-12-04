import { createSelector } from '@ngxs/store';
import { DwellingsStateModel } from './dwellings.state';
import { DwellingsStore } from './dwellings.store';

export class DwellingsQuery {
  static readonly dwellings = createSelector(
    [DwellingsStore],
    (state: DwellingsStateModel) => state.dwellings,
  );
  static readonly hasLoaded = createSelector(
    [DwellingsStore],
    (state: DwellingsStateModel) => state.hasLoaded,
  );
  static readonly isLoading = createSelector(
    [DwellingsStore],
    (state: DwellingsStateModel) => state.isLoading,
  );
  static readonly error = createSelector(
    [DwellingsStore],
    (state: DwellingsStateModel) => state.error,
  );
}
