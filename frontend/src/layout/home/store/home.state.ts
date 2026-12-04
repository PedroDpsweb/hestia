export interface HomeStateModel {
  hasDwellings: boolean | null;
  isLoading: boolean;
  error: string | null;
}

export const INITIAL_HOME_STATE: HomeStateModel = {
  hasDwellings: null,
  isLoading: false,
  error: null,
};
