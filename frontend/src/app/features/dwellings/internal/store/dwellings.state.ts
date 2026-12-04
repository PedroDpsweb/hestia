import { Dwelling } from '@app/features/dwellings/internal/models/dwelling.model';

export interface DwellingsStateModel {
  dwellings: Dwelling[];
  hasLoaded: boolean;
  isLoading: boolean;
  error: string | null;
}

export const INITIAL_DWELLINGS_STATE: DwellingsStateModel = {
  dwellings: [],
  hasLoaded: false,
  isLoading: false,
  error: null,
};
