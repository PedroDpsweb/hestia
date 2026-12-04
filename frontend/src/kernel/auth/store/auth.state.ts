import { SignedInUser } from '../models/signed-in-user.model';

export interface AuthStateModel {
  user: SignedInUser | null;
  returnPath: string | null;
  isLoading: boolean;
  error: string | null;
}

export const INITIAL_AUTH_STATE: AuthStateModel = {
  user: null,
  returnPath: null,
  isLoading: false,
  error: null,
};

export function errorMessageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
